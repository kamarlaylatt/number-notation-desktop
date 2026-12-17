# Backend API endpoints

All six endpoints below are implemented and wired up. They live in
`simple-notation-api` (a separate repo, Laravel — run locally via Laravel
Sail — with a Filament admin dashboard over the data they write), not the
Express/Prisma/better-auth backend `docs/ARCHITECTURE.md` originally
described this spec as targeting; that plan changed after this doc was
written, and the shape below is what actually shipped. Each endpoint is
called from its own hook in `src/hooks/` (see that directory's CLAUDE.md),
and `http://localhost` (the Sail dev port) is in `devCsp`'s `connect-src` in
`src-tauri/tauri.conf.json`. The repo-root `.env` now points
`VITE_API_BASE_URL` at the production Laravel Cloud host
(`https://simple-notation-api-production-zltqqu.laravel.cloud`), and that host
is in `connect-src` in **both** `csp` and `devCsp` — the dev host is kept there
too so local overrides still work.

This file remains the reference for each endpoint's exact request/response
shape — that part didn't change.

There used to be a sixth endpoint, `POST /api/export-log`, that recorded
which export format and preview mode a user picked. It has been **removed**
from the frontend: export tracking now goes straight to Google Analytics
(GA4) via `gtag`, client-side, instead of round-tripping through this
backend — see `src/lib/analytics.ts` and root `CLAUDE.md`'s Google Analytics
section. If `simple-notation-api` still exposes `/api/export-log`, nothing
in this app calls it anymore.

## Conventions shared by every endpoint below

- **Unauthenticated, rate-limited.** None of these need a signed-in user; all
  of them accept input from anyone who can reach the app, so each needs its
  own rate limit to prevent abuse (the frontend has no CAPTCHA or similar).
- **Error shape.** `src/lib/api.ts`'s `describeErrorBody` expects a handled
  error to come back as `{ "message": "..." }` on a 4xx/5xx JSON body — that's
  the one shape the frontend renders directly in a toast. An *unhandled*
  failure that falls through to Express's default handler arrives as HTML and
  the frontend degrades that to a generic "Request failed (500)" — fine as a
  fallback, but a real `{ message }` on expected failure modes (validation,
  rate limit) gives the user a much better message.
- **CORS.** This app calls the backend from three different origins depending
  on platform (`tauri://localhost`, `http://tauri.localhost`, plus
  `http://localhost:1420` in dev), plus `FRONTEND_URL` for a deployed website —
  `simple-notation-api`'s `config/cors.php` allows all four.
- **Base URL.** The frontend calls `${VITE_API_BASE_URL}${path}` — see
  `.env.example` at the repo root.

---

## 1. Feedback

**`POST /api/feedback`**

```json
{
  "email": "kamar@gmail.com",
  "description": "something feedback ......"
}
```

| Field | Type | Notes |
|---|---|---|
| `email` | `string`, optional | Only present if the user wants a reply — see the "Email (optional...)" field in `src/pages/feedback-page.tsx`. |
| `description` | `string`, required | The feedback message itself. Frontend already blocks submit on an empty/whitespace-only value. |

**Response:** `201 { "id": "..." }`

This one's already documented in the doc comment atop `FeedbackPage` and in
`src/pages/CLAUDE.md` — this section just restates it here so all five live
in one place for the backend handoff.

---

## 2. Donation methods

The list of payment methods `SupportPage` lets a user pick from — no more
hardcoded `"kpay"`/`"cbpay"`/`"kplus"` frontend enum. Fully admin-managed in
Filament (`DonationMethodResource`): label, QR image upload, an active flag,
and a sort order.

**`GET /api/donation-methods`**

```json
[
  {
    "id": 1,
    "label": "KPay",
    "qrUrl": "https://.../donation-methods/....png",
    "qrDownloadUrl": "https://<api-host>/api/donation-methods/1/qr"
  }
]
```

Only active methods with a QR uploaded are listed, ordered by the admin's
sort order. `id` is what the client sends back as `donationMethodId` below.
`qrUrl` is the public R2 object used by `<img src>`; `qrDownloadUrl` is the
backend proxy below, used for saving the image. Read-only, no request body;
returns `[]` rather than an error when nothing is configured yet —
`SupportPage` renders an explicit "no methods available" message for that
case rather than an empty picker.

**`GET /api/donation-methods/{id}/qr`**

Streams the QR image bytes from the configured storage disk with the right
`Content-Type` and a 1-hour public cache. 404 for an inactive method, one
without a QR, or a missing file. R2 serves `qrUrl` without CORS headers, so
a cross-origin `fetch()` of it is refused; this route is on the API host
(already allowed by CORS and `connect-src`) and is what
`downloadBinaryUrl()` (`src/lib/api-client.ts`) fetches as a blob before
handing it to a real `<a download>` — that's how `SupportPage`'s download
button works on desktop, Android and the website alike.

---

## 3. Support / donation confirmation

A user who donated via one of the methods from `GET /api/donation-methods`
can submit proof so it can be manually confirmed (in the Filament admin
dashboard, via a "Confirm donation" action). The screenshot is **required**
on the frontend (Send stays disabled without one), so unlike the other
endpoints here, this request body is `multipart/form-data`, not JSON —
`apiRequest()` (`src/lib/api-client.ts`) sends a `FormData` body as-is rather
than JSON-encoding it, and `buildDonationFormData()` (`src/lib/api.ts`) is
what builds one from the payload.

**`POST /api/donations`** — `multipart/form-data`

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | Shown in the UI without an "(optional)" label, but not currently blocked on empty client-side. Recommend the backend require it and the frontend be tightened to match, rather than accepting it as truly optional. |
| `amount` | `string` | Free text, not a strict number — the placeholder is `"5000 MMK"`, i.e. it may include a currency label. Don't assume a parseable numeric type. |
| `email` | `string`, optional | Same "optional, for a reply" pattern as the feedback endpoint. |
| `description` | `string`, required | Frontend blocks submit without this. |
| `donationMethodId` | `number` | The `id` of one of the rows from `GET /api/donation-methods` — validate it names an active method (deactivated or unknown ids are rejected). |
| `screenshot` | file (image) | Required — Send stays disabled until one is attached. Frontend only sets `accept="image/*"`; enforce an actual content-type/size check server-side, don't trust the client. |

**Response:** `201 { "id": "..." }`

---

## 4. Version check

**`GET /api/version-check?platform=desktop|android&version=0.3.0`**

Query params identify what's asking, so the server can decide per-platform
(a desktop build and an Android build could ship on different cadences).

**Response:**

```json
{
  "latestVersion": "0.4.0",
  "forceUpdate": false,
  "updateUrl": "https://example.com/download",
  "message": "Optional note to show alongside the prompt"
}
```

| Field | Type | Notes |
|---|---|---|
| `latestVersion` | `string` | For display ("a new version is available"). |
| `forceUpdate` | `boolean` | **The field that matters most here** — computed server-side (e.g. against a `minSupportedVersion` the server tracks) so the frontend never has to implement its own semver comparison. `true` means the app should block usage until the user updates, not just nudge. |
| `updateUrl` | `string`, optional | Where "Update" should send the user (store listing / direct download). |
| `message` | `string`, optional | Optional human-readable note (e.g. "This version is no longer supported"). |

Wired up via `use-version-check.ts` (`src/hooks/`), called once on launch from
`App.tsx`; a blocking `VersionCheckDialog` (`src/components/`) shows only when
`forceUpdate` is true.

---

## 5. Contact us

**`GET /api/contact`**

```json
{
  "facebookPage": "https://facebook.com/...",
  "email": "support@example.com",
  "phoneNumbers": ["+95 9 xxx xxx xxx"]
}
```

Read-only, no request body. `phoneNumbers` is an array since there may be
more than one; return an empty array rather than omitting the field if none
are configured, so the frontend doesn't need an `undefined` check on top of
an empty-array check.

Wired up via `use-contact.ts` (`src/hooks/`), consumed by the "Contact Us"
section on `AboutPage` — falls back to placeholder text if the fetch hasn't
resolved, isn't configured, or the backend hasn't set real values yet.
