import { useEffect, useState } from "react";
import { HandCoinsIcon, ImageUpIcon, QrCodeIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface SupportOption {
  label: string;
  /** Served from `public/qr/`, so referenced as an absolute path — swap in the
   *  real photo at this path once it's provided. Falls back to a placeholder
   *  tile (see `QrCard`) until the file exists, rather than a broken-image icon. */
  src: string;
}

const SUPPORT_OPTIONS: SupportOption[] = [
  { label: "KPay", src: "/qr/kpay.png" },
  { label: "CB Pay", src: "/qr/cbpay.png" },
  { label: "K+", src: "/qr/kplus.png" },
];

function QrCard({ label, src }: SupportOption) {
  const [failed, setFailed] = useState(false);

  // A method switch swaps `src` on the same mounted `QrCard` — reset so a
  // previous method's load failure doesn't stick to the newly selected one.
  useEffect(() => setFailed(false), [src]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rack-inset flex size-48 items-center justify-center overflow-hidden">
        {failed ? (
          <QrCodeIcon className="size-12 text-muted-foreground" />
        ) : (
          <img
            src={src}
            alt={`${label} QR code`}
            className="size-full object-contain"
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <div className="rack-label text-sm">{label}</div>
    </div>
  );
}

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `editor-toolbar.tsx`'s ⋮ dropdown and the native File menu,
 *  same as `AboutPage`. The three QR codes in `SUPPORT_OPTIONS` are
 *  placeholders until the real photos are dropped into `public/qr/`;
 *  `QrCard` degrades to a generic icon tile rather than a broken-image glyph
 *  until each file exists. A `.rack-segment` picks which method's QR is
 *  shown (only one at a time, not the old three-up grid), matching the
 *  segmented-control pattern in `settings-page.tsx`.
 *
 *  The "I've sent it" form below is local `useState`, same as
 *  `FeedbackPage`'s message/email fields — scratch UI state, not song-draft
 *  data, so it stays outside `useSongActions`/undo-redo. `handleSubmit` is
 *  still a stub for the same reason as `FeedbackPage`'s: `number-notation-api`
 *  has no donation-confirmation endpoint yet. Wiring it up needs one more
 *  step than `FeedbackPage` did — the screenshot means the request body has
 *  to be `multipart/form-data` (name, amount, email?, description, method,
 *  and the file), not the plain JSON `apiRequest()` sends today — so either extend
 *  `apiRequest` with a multipart mode or post via a separate `fetch` call
 *  directly. Otherwise the same three steps apply: add
 *  `POST /api/donations` (unauthenticated, rate-limited) to the backend,
 *  add that host to `connect-src` in both CSP strings in
 *  `src-tauri/tauri.conf.json`, and call it from a hook in `src/hooks/` that
 *  toasts via `apiErrorToMessage`. The stub has no `catch`, only `finally` —
 *  a real call needs one. Whoever wires up real delivery should update this
 *  comment. */
export function SupportPage() {
  const navigate = useNavigate();
  const onClose = () => navigate("/");

  const [selected, setSelected] = useState<SupportOption>(SUPPORT_OPTIONS[0]);

  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [email, setEmail] = useState("");
  const [description, setDescription] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!screenshot) {
      setScreenshotPreview(null);
      return;
    }
    const url = URL.createObjectURL(screenshot);
    setScreenshotPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [screenshot]);

  const handleSubmit = async () => {
    if (!description.trim() || !screenshot) return;
    setSubmitting(true);
    try {
      // TODO: replace with the real delivery mechanism (see doc comment above).
      await new Promise((resolve) => setTimeout(resolve, 300));
      toast.success("Thanks! We'll confirm your donation shortly.");
      setName("");
      setAmount("");
      setEmail("");
      setDescription("");
      setScreenshot(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label flex items-center gap-2 text-[0.9375rem]">
            <HandCoinsIcon className="size-4" />
            Support
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "flex flex-col gap-4 py-4")}>
          <div className="rack-panel flex flex-col items-center gap-4 p-4">
            <div className="self-stretch">
              <div className="font-medium">Support Simple Notation</div>
              <div className="text-sm text-muted-foreground">
                Simple Notation is developed independently. If it's been useful
                to you, pick a method below and scan the QR code with your
                banking app to help support its development. Thank you!
              </div>
            </div>

            <div className="rack-segment text-xs">
              {SUPPORT_OPTIONS.map((option) => (
                <button
                  key={option.label}
                  onClick={() => setSelected(option)}
                  aria-pressed={selected.label === option.label}
                  className="py-1.5 px-4"
                >
                  {option.label}
                </button>
              ))}
            </div>

            <QrCard {...selected} />
          </div>

          <div className="rack-panel flex flex-col gap-4 p-4">
            <div>
              <div className="font-medium">Sent a donation?</div>
              <div className="text-sm text-muted-foreground">
                Let us know so we can confirm it — a screenshot of the
                transaction is required.
              </div>
            </div>

            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
              aria-label="Name"
              className="rack-inset w-full px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (e.g. 5000 MMK)"
              aria-label="Amount"
              className="rack-inset w-full px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional, if you'd like a reply)"
              aria-label="Email (optional)"
              className="rack-inset w-full px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Anything you'd like to say about the app, or details about your donation."
              rows={4}
              aria-label="Description"
              className="rack-inset w-full resize-none px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <div className="flex flex-col gap-1.5">
              <label htmlFor="donation-screenshot" className="text-sm text-muted-foreground">
                Payment screenshot
              </label>
              {screenshotPreview ? (
                <div className="rack-inset relative flex size-28 items-center justify-center overflow-hidden">
                  <img
                    src={screenshotPreview}
                    alt="Payment screenshot preview"
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setScreenshot(null)}
                    aria-label="Remove screenshot"
                    className="absolute right-1 top-1 rounded-full bg-background/80 p-1"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </div>
              ) : (
                <label
                  htmlFor="donation-screenshot"
                  className="rack-inset flex size-28 cursor-pointer flex-col items-center justify-center gap-1 text-muted-foreground"
                >
                  <ImageUpIcon className="size-6" />
                  <span className="text-xs">Attach</span>
                </label>
              )}
              <input
                id="donation-screenshot"
                type="file"
                accept="image/*"
                onChange={(e) => setScreenshot(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </div>

            <Button
              onClick={handleSubmit}
              disabled={!description.trim() || !screenshot || submitting}
              className="self-end"
            >
              {submitting ? "Sending…" : "Send"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
