import type { PreviewMode } from "@/lib/music";

/** Pure helpers for talking to `simple-notation-api` — URL building, the typed
 *  error shape, the per-endpoint request/response shapes, and the "what do we
 *  show the user?" mapping. Deliberately free of `fetch`, React and Tauri so
 *  the whole file is unit-testable in the repo's plain-`node` Vitest
 *  environment; the transport lives next door in `api-client.ts`. */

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

// ---------------------------------------------------------------------------
// The five endpoints in docs/backend-api-endpoints.md. Request/response shapes
// live here (not in the hook that calls them) so the wire format is defined
// once and typo'd field names fail typecheck rather than a silent 422.

/** `POST /api/export-log` — fire-and-forget, no response body consumed.
 *  `exportType` is deliberately narrower than the general `PreviewMode`-style
 *  union: it's the exact set `ExportAction` (`use-export-format-prompt.ts`)
 *  can produce today, not redeclared here since `lib` may not import from
 *  `hooks` — see the root CLAUDE.md's layering rule. */
export interface ExportLogPayload {
  exportType: "pdf" | "copy";
  previewType: PreviewMode;
}

/** `POST /api/feedback` → `201 { id }`. */
export interface FeedbackPayload {
  /** Only sent if the user wants a reply. */
  email?: string;
  description: string;
}

export interface FeedbackResponse {
  id: string;
}

/** `GET /api/donation-methods` → `200 [{ id, label, qrUrl }, …]`, admin-managed
 *  and already filtered/ordered server-side (active, QR uploaded, by sort
 *  order) — nothing here to re-filter or re-sort. `id` is what a submission
 *  sends back as `DonationPayload.donationMethodId`; there's no separate slug
 *  concept the way there used to be (`"kpay"`/`"cbpay"`/`"kplus"`) now that
 *  the method list itself is dynamic rather than a fixed frontend enum. */
export interface DonationMethodOption {
  id: number;
  label: string;
  qrUrl: string;
}

/** `POST /api/donations` → `201 { id }`. Sent as `multipart/form-data`
 *  (`buildDonationFormData` below), not JSON, because of `screenshot`. */
export interface DonationPayload {
  name: string;
  amount: string;
  email?: string;
  description: string;
  donationMethodId: number;
  screenshot: File;
}

export interface DonationResponse {
  id: string;
}

/** Field-for-field the multipart body `POST /api/donations` expects. Kept
 *  here, not in `use-donation.ts`, so it's covered by this file's tests —
 *  `FormData` needs no `fetch`/DOM beyond what Vitest's `node` environment
 *  already provides (Node's global `FormData`), so this stays testable
 *  without pulling the hook (and React) into the test. */
export function buildDonationFormData(payload: DonationPayload): FormData {
  const formData = new FormData();
  formData.set("name", payload.name);
  formData.set("amount", payload.amount);
  if (payload.email) formData.set("email", payload.email);
  formData.set("description", payload.description);
  formData.set("donationMethodId", String(payload.donationMethodId));
  formData.set("screenshot", payload.screenshot);
  return formData;
}

/** `GET /api/version-check?platform=…&version=…`. */
export type VersionCheckPlatform = "desktop" | "android";

export interface VersionCheckResponse {
  latestVersion: string;
  /** The field that matters most — computed server-side, so this app never
   *  implements its own semver comparison. `true` means block usage until
   *  the user updates, not just nudge. */
  forceUpdate: boolean;
  updateUrl?: string;
  message?: string;
}

/** `GET /api/contact`. `phoneNumbers` is always an array (possibly empty),
 *  never omitted — see the endpoint doc. */
export interface ContactInfo {
  facebookPage: string | null;
  email: string | null;
  phoneNumbers: string[];
}
