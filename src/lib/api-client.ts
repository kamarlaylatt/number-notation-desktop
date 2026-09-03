import { API_TIMEOUT_MS } from "@/lib/constants";
import { ApiError, describeErrorBody, joinApiUrl, normalizeBaseUrl } from "@/lib/api";

/** The HTTP transport for `number-notation-api`.
 *
 *  Plain `fetch`, not `@tauri-apps/plugin-http`: the app ships as a desktop
 *  webview, an Android webview *and* a plain website, and `fetch` is the one
 *  code path all three share. The cost is that the backend's CORS policy and
 *  `tauri.conf.json`'s CSP `connect-src` both have to allow this app's origin —
 *  see `docs/ARCHITECTURE.md`.
 *
 *  Like `song-file.ts`'s `invoke` wrappers, this file is deliberately left out
 *  of the test suite: everything decidable without a network lives in `api.ts`
 *  and is tested there. */

/** Baked in at build time by Vite from the repo-root `.env` (see
 *  `src/vite-env.d.ts`). `""` when unset — the app then runs with networking
 *  disabled rather than issuing requests relative to the webview's own origin. */
export const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);

export function isApiConfigured(): boolean {
  return API_BASE_URL !== "";
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** JSON-encoded into the body; sets `Content-Type` automatically. */
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  /** The seam auth will eventually use — a bearer token goes here. Nothing
   *  sends credentials/cookies today; see `docs/ARCHITECTURE.md` for why the
   *  app should use tokens rather than better-auth's cross-site cookies. */
  headers?: Record<string, string>;
  /** Caller-owned cancellation, composed with the timeout below. An abort from
   *  *this* signal propagates as-is (an `AbortError`), not as an `ApiError` —
   *  the caller asked for it, so it isn't a failure to report. */
  signal?: AbortSignal;
  timeoutMs?: number;
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** Throws `ApiError` for every failure mode; resolves with the parsed JSON body
 *  on 2xx (and `undefined` for a 204 or an empty body). */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    method = "GET",
    body,
    query,
    headers,
    signal,
    timeoutMs = API_TIMEOUT_MS,
  } = options;

  if (!API_BASE_URL) {
    throw new ApiError(
      "not-configured",
      "VITE_API_BASE_URL was not set when this build was made.",
    );
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener("abort", forwardAbort);

  let response: Response;
  try {
    response = await fetch(joinApiUrl(API_BASE_URL, path, query), {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError("timeout", `The request took longer than ${timeoutMs}ms.`, { cause: err });
    }
    if (signal?.aborted) throw err;
    // A CORS refusal is indistinguishable from being offline here — the browser
    // deliberately withholds the detail. Both are "network".
    throw new ApiError("network", "The network request failed.", { cause: err });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }

  // Read as text first, then try to parse: the backend's unhandled errors are
  // HTML, so `response.json()` would throw over the top of the real status.
  const raw = await response.text();

  if (!response.ok) {
    throw new ApiError(
      "http",
      describeErrorBody(response.status, response.headers.get("content-type"), raw),
      { status: response.status, body: safeParse(raw) },
    );
  }

  if (response.status === 204 || raw.trim() === "") return undefined as T;

  const parsed = safeParse(raw);
  if (parsed === undefined) {
    throw new ApiError("malformed", "The server's response wasn't valid JSON.");
  }
  return parsed as T;
}
