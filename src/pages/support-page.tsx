import { useEffect, useState } from "react";
import { DownloadIcon, HandCoinsIcon, ImageUpIcon, QrCodeIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useDonation } from "@/hooks/use-donation";
import { useDonationMethods } from "@/hooks/use-donation-methods";
import { useQrDownload } from "@/hooks/use-qr-download";
import type { DonationMethodOption } from "@/lib/api";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

function qrFilename({ label, qrUrl }: DonationMethodOption): string {
  // Keep the admin-uploaded filename (and its extension) when possible.
  return qrUrl.split("/").pop() || `${label}-QR.png`;
}

function QrCard({
  method,
  onViewQr,
}: {
  method: DonationMethodOption;
  onViewQr: () => void;
}) {
  const { label, qrUrl, qrDownloadUrl } = method;
  const [failed, setFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const downloadQr = useQrDownload();

  // A method switch swaps `qrUrl` on the same mounted `QrCard` — reset so a
  // previous method's load failure doesn't stick to the newly selected one.
  useEffect(() => setFailed(false), [qrUrl]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadQr(qrDownloadUrl, qrFilename(method));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="rack-inset flex size-48 items-center justify-center overflow-hidden">
        {failed ? (
          <QrCodeIcon className="size-12 text-muted-foreground" />
        ) : (
          <button
            type="button"
            onClick={onViewQr}
            title="View QR code"
            aria-label={`View ${label} QR code`}
            className="size-full cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <img
              src={qrUrl}
              alt={`${label} QR code`}
              className="size-full object-contain"
              onError={() => setFailed(true)}
            />
          </button>
        )}
      </div>
      <div className="flex items-center gap-1">
        <div className="rack-label text-sm">{label}</div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={handleDownload}
          disabled={downloading}
          title="Download QR code"
          aria-label="Download QR code"
        >
          <DownloadIcon className="size-4" />
        </Button>
      </div>
    </div>
  );
}

/** Full-screen QR image viewer opened by tapping the QR card. Same fixed
 *  overlay shape as the page itself (rack-brushed sub-header, X close);
 *  Escape and a backdrop click also close. */
function QrViewer({
  method,
  onClose,
}: {
  method: DonationMethodOption;
  onClose: () => void;
}) {
  const downloadQr = useQrDownload();
  const [failed, setFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const { label, qrUrl, qrDownloadUrl } = method;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadQr(qrDownloadUrl, qrFilename(method));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background"
      role="dialog"
      aria-modal="true"
      aria-label={`${label} QR code`}
    >
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label text-[0.9375rem]">{label} QR code</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div
        className="flex flex-1 items-center justify-center overflow-y-auto p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex w-full max-w-72 items-center justify-center rounded-xl bg-white p-3">
            {failed ? (
              <QrCodeIcon className="size-16 text-muted-foreground" />
            ) : (
              <img
                src={qrUrl}
                alt={`${label} QR code`}
                className="h-auto w-full object-contain"
                onError={() => setFailed(true)}
              />
            )}
          </div>
          <p className="rack-label text-base">{label}</p>
          <Button onClick={handleDownload} disabled={downloading}>
            <DownloadIcon className="size-4" />
            {downloading ? "Downloading…" : "Download QR code"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `editor-toolbar.tsx`'s ⋮ dropdown and the native File menu,
 *  same as `AboutPage`. The donation methods and their QR codes come from
 *  `useDonationMethods()` (`GET /api/donation-methods`) — there's no
 *  hardcoded list or local fallback the way `AboutPage`'s contact methods
 *  have one, since an admin manages the real list entirely through the
 *  Filament panel; `QrCard` still degrades a broken/slow image load to a
 *  generic icon tile, same as before. A native `<select>` (not the
 *  `.rack-segment` this used to be) picks which method is shown, since the
 *  method count is now admin-controlled and unbounded — a segmented control
 *  clips its overflow rather than wrapping it at narrow widths once there
 *  are more than a handful of options.
 *
 *  The "I've sent it" form below is local `useState`, same as
 *  `FeedbackPage`'s message/email fields — scratch UI state, not song-draft
 *  data, so it stays outside `useSongActions`/undo-redo. Submits via
 *  `useDonation()` (`src/hooks/use-donation.ts`), same boolean-return/
 *  toast-on-failure contract as `useFeedback()` — the one difference being
 *  the request body, which needs `multipart/form-data` because of the
 *  screenshot (see that hook's doc comment). */
export function SupportPage() {
  const navigate = useNavigate();
  const submitDonation = useDonation();
  const { methods, loading, error } = useDonationMethods();
  const onClose = () => navigate("/");

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [viewingQr, setViewingQr] = useState<DonationMethodOption | null>(null);

  // Defaults to the first method once the list arrives, and re-picks if the
  // selected id ever stops matching one (not expected from a single mount-time
  // fetch, but keeps the invariant honest rather than assuming it).
  useEffect(() => {
    setSelectedId((current) => {
      if (methods.length === 0) return null;
      return current !== null && methods.some((m) => m.id === current) ? current : methods[0].id;
    });
  }, [methods]);

  const selected = methods.find((m) => m.id === selectedId) ?? null;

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
    if (!description.trim() || !screenshot || !selected) return;
    setSubmitting(true);
    try {
      const ok = await submitDonation({
        name: name.trim(),
        amount: amount.trim(),
        email: email.trim() || undefined,
        description: description.trim(),
        donationMethodId: selected.id,
        screenshot,
      });
      if (!ok) return;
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

            {loading ? (
              <div className="py-6 text-sm text-muted-foreground">Loading donation methods…</div>
            ) : error ? (
              <div className="py-6 text-sm text-muted-foreground">
                Couldn't load donation methods — check your connection and reopen this page.
              </div>
            ) : methods.length === 0 ? (
              <div className="py-6 text-sm text-muted-foreground">
                No donation methods are available right now.
              </div>
            ) : (
              <>
                <select
                  value={selected?.id ?? ""}
                  onChange={(e) => setSelectedId(Number(e.target.value))}
                  aria-label="Donation method"
                  className="rack-inset w-full max-w-56 px-3 py-2 text-sm"
                >
                  {methods.map((method) => (
                    <option key={method.id} value={method.id}>
                      {method.label}
                    </option>
                  ))}
                </select>

                {selected && (
                  <QrCard method={selected} onViewQr={() => setViewingQr(selected)} />
                )}
              </>
            )}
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
              disabled={!description.trim() || !screenshot || !selected || submitting}
              className="self-end"
            >
              {submitting ? "Sending…" : "Send"}
            </Button>
          </div>
        </div>
      </div>

      {viewingQr && <QrViewer method={viewingQr} onClose={() => setViewingQr(null)} />}
    </div>
  );
}
