# Backend API endpoints — proposal

This is a spec to hand to the `number-notation-api` backend dev, not
documentation of something that exists yet. As of this writing the backend
(Express 5 + Prisma + better-auth on Postgres, per `docs/ARCHITECTURE.md`'s
"Backend API" section) only has `/api/mysongs` and `/api/collections`; none of
the five endpoints below exist. The frontend transport (`apiRequest()` in
`src/lib/api-client.ts`) already exists and needs no changes to call any of
these — only the endpoints themselves, plus two things on the frontend side
per endpoint once it's live: add the host to `connect-src` in **both** CSP
strings in `src-tauri/tauri.conf.json` (today only `devCsp` has one), and wire
the call into a hook in `src/hooks/`.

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
- **CORS.** The backend's CORS today is a single `FRONTEND_URL` origin. This
  app calls it from three different origins depending on platform
  (`tauri://localhost`, `http://tauri.localhost`, plus `http://localhost:1420`
  in dev) — all three need to be allowed before *any* of these endpoints are
  reachable, not something to solve per-endpoint.
- **Base URL.** The frontend calls `${VITE_API_BASE_URL}${path}` — see
  `.env.example` at the repo root.

---

## 1. Export log

Fire-and-forget analytics: record which export format and preview mode a user
picked. No response body is consumed by the frontend, so any 2xx is fine.

**`POST /api/export-log`**

```json
{
  "exportType": "pdf",
  "previewType": "chords"
}
```

| Field | Type | Notes |
|---|---|---|
| `exportType` | `"pdf" \| "copy"` | These are the *only* two values the app currently produces — see `ExportAction` in `src/hooks/use-export-format-prompt.ts`. There's no in-app action today that would send a third `"save"` value: the toolbar's `Save` writes the `.sn` file directly and never goes through the export-format dialog this log would hook into. If product wants `.sn` saves logged too, that's a separate event this endpoint should still be able to take (e.g. a third `exportType`), but confirm the enum before backend commits to a fixed 2- vs 3-value type. |
| `previewType` | `"chords" \| "cl" \| "clean" \| "lyrics"` | Exact values from `PreviewMode` in `src/lib/music.ts` (`PREVIEW_MODES`) — `"chords"` = Chords, `"cl"` = C & L, `"clean"` = Clean L, `"lyrics"` = Lyrics. Recommend the backend accept these exact strings rather than friendlier names like `chord_lyric`/`clean_l`, so the frontend doesn't need a translation layer between its own enum and the wire format. |

**Response:** `201` (or `204`), empty body.

---

## 2. Feedback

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

## 3. Support / donation confirmation

A user who donated via one of the QR codes on `src/pages/support-page.tsx`
can submit proof so it can be manually confirmed. The screenshot is
**required** on the frontend (Send stays disabled without one), so unlike the
other four endpoints here, this request body must be `multipart/form-data`,
not JSON — `apiRequest()` sends JSON today and doesn't yet support multipart,
so this is the one endpoint that needs a frontend transport change (not just
a hook) before it can be wired up.

**`POST /api/donations`** — `multipart/form-data`

| Field | Type | Notes |
|---|---|---|
| `name` | `string` | Shown in the UI without an "(optional)" label, but not currently blocked on empty client-side. Recommend the backend require it and the frontend be tightened to match, rather than accepting it as truly optional. |
| `amount` | `string` | Free text, not a strict number — the placeholder is `"5000 MMK"`, i.e. it may include a currency label. Don't assume a parseable numeric type. |
| `email` | `string`, optional | Same "optional, for a reply" pattern as the feedback endpoint. |
| `description` | `string`, required | Frontend blocks submit without this. |
| `method` | `"kpay" \| "cbpay" \| "kplus"` | Which QR the user scanned — send the slug form (matching the `public/qr/{kpay,cbpay,kplus}.png` filenames) rather than the display label (`"KPay"`/`"CB Pay"`/`"K+"`), so the wire value doesn't change if a display label is retitled later. |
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

Nothing in the frontend calls this yet — there's no update-check hook or UI
today, so whoever wires this up also needs to build that (a check on launch,
a dialog gated on `forceUpdate`, etc.), not just the API call itself.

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

Like version check, nothing calls this yet — it needs a small "Contact us"
UI surface added (its own page, or a section of `AboutPage`) once the
endpoint exists.
