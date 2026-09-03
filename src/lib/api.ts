/** Pure helpers for talking to `number-notation-api` — URL building, the typed
 *  error shape, and the "what do we show the user?" mapping. Deliberately free
 *  of `fetch`, React and Tauri so the whole file is unit-testable in the repo's
 *  plain-`node` Vitest environment; the transport lives next door in
 *  `api-client.ts`. */

/** Why a request failed. Callers switch on this rather than sniffing messages. */
export type ApiErrorKind =
  /** `VITE_API_BASE_URL` was not set when this bundle was built. */
  | "not-configured"
  /** `fetch` itself rejected — offline, DNS failure, or a CORS refusal. */
  | "network"
  /** Our own timeout fired (not the caller's `signal`). */
  | "timeout"
  /** The server answered, with a non-2xx status. */
  | "http"
  /** 2xx, but the body wasn't the JSON we expected. */
  | "malformed";

export interface ApiErrorOptions {
  /** Only set when `kind === "http"`. */
  status?: number;
  /** The parsed response body, when the server actually sent JSON. */
  body?: unknown;
  cause?: unknown;
}

/** The only error type `apiRequest` throws. `message` is safe to show a user:
 *  for an `http` failure it is already `describeErrorBody`'s output. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly body?: unknown;

  constructor(kind: ApiErrorKind, message: string, options: ApiErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "ApiError";
    this.kind = kind;
    this.status = options.status;
    this.body = options.body;
    // Subclassing a built-in loses the prototype chain under some downlevel
    // emits, which would break every `instanceof ApiError` check.
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

/** Trailing slashes stripped so `joinApiUrl` can always add exactly one.
 *  `""` is the sentinel for "not configured" — see `isApiConfigured`. */
export function normalizeBaseUrl(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  return trimmed.replace(/\/+$/, "");
}

/** `joinApiUrl("https://x", "api/songs", { page: 2, q: undefined })`
 *  → `"https://x/api/songs?page=2"`. Undefined query values are dropped so a
 *  caller can spread optional filters in without pre-filtering them. */
export function joinApiUrl(
  base: string,
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined) continue;
    params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${base}${suffix}?${search}` : `${base}${suffix}`;
}

/** Longest server-supplied message we'll pass through to a toast. The backend
 *  has no global error handler, so an unhandled failure can return a whole HTML
 *  stack trace; this keeps one from becoming the toast. */
const MAX_SERVER_MESSAGE_LENGTH = 200;

/** Best-effort `{ "message": … }` extraction. The backend shapes its handled
 *  400/401/404s that way, but an *unhandled* failure falls through to Express's
 *  default handler and arrives as **HTML**, so this must never throw and must
 *  never return HTML. Anything unrecognizable becomes a generic status line. */
export function describeErrorBody(
  status: number,
  contentType: string | null,
  rawBody: string,
): string {
  const generic = `Request failed (${status})`;
  if (contentType && !contentType.toLowerCase().includes("json")) return generic;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return generic;
  }
  if (typeof parsed !== "object" || parsed === null) return generic;
  const message = (parsed as { message?: unknown }).message;
  if (typeof message !== "string") return generic;
  const trimmed = message.trim();
  if (!trimmed) return generic;
  return trimmed.slice(0, MAX_SERVER_MESSAGE_LENGTH);
}

/** The single place a thrown value becomes user-facing text, so every call site
 *  toasts the same sentences for the same failures. */
export function apiErrorToMessage(err: unknown): string {
  if (!(err instanceof ApiError)) return String(err);
  switch (err.kind) {
    case "not-configured":
      return "This build isn't set up to reach the server.";
    case "network":
      return "Couldn't reach the server — check your connection.";
    case "timeout":
      return "The server took too long to respond.";
    case "malformed":
      return "The server sent an unexpected response.";
    case "http":
      return err.message;
  }
}

/** The backend's list envelope (`src/lib/pagination.ts` over there). Nothing
 *  consumes it yet — it's here so the songs/collections endpoints don't each
 *  invent their own name for the same four fields. */
export interface Paginated<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}
