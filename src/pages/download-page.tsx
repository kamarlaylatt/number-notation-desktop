import {
  AppleIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LaptopIcon,
  MonitorIcon,
  SmartphoneIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import QRCode from "react-qr-code";

import { Button } from "@/components/ui/button";
import { AppMark } from "@/components/site-header";
import { useOpenExternal } from "@/hooks/use-open-external";
import {
  APP_DOWNLOAD_TARGETS,
  classifyDownloadLink,
  type AppDownloadPlatform,
  type AppDownloadTarget,
  type DownloadLinkKind,
} from "@/lib/app-downloads";
import { EDITOR_SHELL } from "@/lib/constants";
import { detectPlatform, type DetectedPlatform } from "@/lib/platform";
import { cn } from "@/lib/utils";

/** Per-platform presentation the pure target list in `lib/app-downloads.ts`
 *  deliberately doesn't carry (icons and copy are UI, URLs are data): the
 *  card blurb and the download button's label. */
const PLATFORM_META: Record<
  AppDownloadPlatform,
  {
    icon: LucideIcon;
    /** Generic wording, used for any non-store link (direct download,
     *  project page, TestFlight, …). */
    blurb: string;
    buttonLabel: string;
    /** Store-specific wording, selected only when `classifyDownloadLink`
     *  matches the key for this platform's URL — so an Android card only
     *  says "Google Play" when its URL really is a Play listing. */
    storeWording?: Partial<
      Record<Exclude<DownloadLinkKind, "direct">, { blurb: string; buttonLabel: string }>
    >;
  }
> = {
  android: {
    icon: SmartphoneIcon,
    blurb: "Phones and tablets — download the Simple Notation Android app.",
    buttonLabel: "Download for Android",
    storeWording: {
      "google-play": {
        blurb: "Phones and tablets — install Simple Notation from Google Play.",
        buttonLabel: "Get on Google Play",
      },
    },
  },
  ios: {
    icon: AppleIcon,
    blurb: "iPhones and iPads — download the Simple Notation iOS app.",
    buttonLabel: "Download for iOS",
    storeWording: {
      "app-store": {
        blurb: "iPhones and iPads — install Simple Notation from the App Store.",
        buttonLabel: "Download on the App Store",
      },
    },
  },
  windows: {
    icon: MonitorIcon,
    blurb: "The desktop app for Windows — work offline on your song files.",
    buttonLabel: "Download for Windows",
  },
  macos: {
    icon: LaptopIcon,
    blurb: "The desktop app for macOS — work offline on your song files.",
    buttonLabel: "Download for macOS",
  },
  linux: {
    icon: TerminalIcon,
    blurb: "The desktop app for Linux — work offline on your song files.",
    buttonLabel: "Download for Linux",
  },
  web: {
    icon: GlobeIcon,
    blurb: "Use Simple Notation right in your browser — no install needed.",
    buttonLabel: "Use on Web",
  },
};

/** One platform card: icon, blurb, download button, and a QR code encoding
 *  the same URL so a desktop-browser visitor can continue on their phone (the
 *  Android card's main use). Only rendered for targets with a configured
 *  URL — unconfigured platforms are grouped into the single "Coming soon"
 *  panel below (`ComingSoonPanel`) instead of each spending a full card on a
 *  disabled button. The QR is drawn as inline SVG by `react-qr-code` on a
 *  fixed white field in both themes, since scanners need that contrast
 *  regardless of the app theme behind it. */
function DownloadCard({
  target,
  isYourDevice,
  onEnlargeQr,
}: {
  target: AppDownloadTarget & { url: string };
  isYourDevice: boolean;
  onEnlargeQr: () => void;
}) {
  const openExternal = useOpenExternal();
  const meta = PLATFORM_META[target.platform];
  const Icon = meta.icon;
  const linkKind = classifyDownloadLink(target.url);
  const storeWording =
    linkKind !== "direct" ? meta.storeWording?.[linkKind] : undefined;
  const blurb = storeWording?.blurb ?? meta.blurb;
  const buttonLabel = storeWording?.buttonLabel ?? meta.buttonLabel;

  return (
    <div className="rack-panel flex flex-col gap-3 p-4 sm:flex-row sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="rack-inset flex size-11 shrink-0 items-center justify-center text-primary">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rack-label text-base">{target.label}</span>
            {isYourDevice && (
              <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[0.625rem] text-primary-foreground">
                Your device
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{blurb}</p>
          <Button
            size="sm"
            className="mt-3"
            onClick={() => void openExternal(target.url)}
          >
            {buttonLabel}
            <ExternalLinkIcon className="size-3.5" />
          </Button>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1 self-start pl-14 sm:pl-0">
        <button
          type="button"
          onClick={onEnlargeQr}
          title="Enlarge QR code"
          aria-label={`Enlarge ${target.label} QR code`}
          className="cursor-pointer rounded-lg bg-white p-2 transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          <QRCode
            value={target.url}
            size={104}
            bgColor="#FFFFFF"
            fgColor="#000000"
            title={`${target.label} download QR code`}
          />
        </button>
        <span className="text-[0.6875rem] text-muted-foreground">
          Tap to enlarge
        </span>
      </div>
    </div>
  );
}

/** The grouped panel for platforms with no configured download URL yet:
 *  one compact `rack-inset` row per platform (icon, name, "Your device"
 *  badge where it applies, "Coming soon" label) instead of a full card with
 *  a disabled button and no QR for each. Hidden entirely once every
 *  platform is configured, so the panel only exists while it's informative.
 *  Rows lay out 2-up at `sm` and up so four pending platforms stay a block,
 *  not a column to scroll past. */
function ComingSoonPanel({
  targets,
  detected,
}: {
  targets: AppDownloadTarget[];
  detected: DetectedPlatform;
}) {
  if (targets.length === 0) return null;

  return (
    <div className="rack-panel flex flex-col gap-3 p-4">
      <div>
        <div className="rack-label text-base">Coming soon</div>
        <p className="mt-1 text-sm text-muted-foreground">
          These platforms aren’t published yet — their download links will
          appear above once they’re ready.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {targets.map((target) => {
          const Icon = PLATFORM_META[target.platform].icon;
          return (
            <div
              key={target.platform}
              className="rack-inset flex items-center gap-3 px-3 py-2"
            >
              <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground">
                <Icon className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                {target.label}
                {detected === target.platform && (
                  <span className="rounded-sm bg-primary px-1.5 py-0.5 text-[0.625rem] text-primary-foreground">
                    Your device
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                Coming soon
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Full-screen QR viewer, opened by tapping a card's QR code: the same
 *  `react-qr-code` SVG at readable size on its fixed white field, the raw
 *  URL as text under it, and an "Open download link" button for someone
 *  already on the device they want to install on. Same fixed-overlay shape
 *  as the page itself (rack-brushed sub-header, X close); Escape and a
 *  click on the backdrop area also close. Rendered as the page root's last
 *  child with `z-50` — no portal needed, unlike `PreviewPanel`'s fullscreen
 *  mode: this root is itself `fixed inset-0`, not a sticky/overflow ancestor
 *  that would clip a fixed descendant. State lives in `DownloadPage`
 *  (`viewingQr`); this component is presentational apart from the
 *  `useOpenExternal` button and its own Escape listener. */
function QrViewer({
  target,
  onClose,
}: {
  target: AppDownloadTarget & { url: string };
  onClose: () => void;
}) {
  const openExternal = useOpenExternal();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background"
      role="dialog"
      aria-modal="true"
      aria-label={`${target.label} QR code`}
    >
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label text-[0.9375rem]">{target.label} QR code</div>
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
          <div className="w-full max-w-72 rounded-xl bg-white p-3">
            <QRCode
              value={target.url}
              size={256}
              style={{ height: "auto", width: "100%" }}
              bgColor="#FFFFFF"
              fgColor="#000000"
              title={`${target.label} download QR code`}
            />
          </div>
          <p className="max-w-sm text-sm text-muted-foreground">
            Scan with your phone to open the {target.label} download link.
          </p>
          <p className="max-w-sm font-mono text-xs break-all text-muted-foreground">
            {target.url}
          </p>
          <Button onClick={() => void openExternal(target.url)}>
            Open download link
            <ExternalLinkIcon className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** "Get the App" page (`/download`): one card per platform with its download
 *  button and QR code. Same full-screen overlay shape as `AboutPage`
 *  (`fixed inset-0 z-50`, rack-brushed sub-header, `EDITOR_SHELL` scroll
 *  column) — see `src/pages/CLAUDE.md`. Reached from the under-header
 *  banner (web builds), the toolbar ⋮ menu, and the About page row; the
 *  buttons leave the app through `useOpenExternal()` like every other
 *  external link, never a bare `<a href>`. */
export function DownloadPage() {
  const navigate = useNavigate();
  const onClose = () => navigate("/");
  const detected = detectPlatform();
  const [viewingQr, setViewingQr] = useState<
    (AppDownloadTarget & { url: string }) | null
  >(null);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label text-[0.9375rem]">Get the App</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "flex flex-col gap-4 py-4")}>
          <div className="rack-panel flex flex-col items-center gap-3 p-6 text-center">
            <span className="rack-inset flex size-14 items-center justify-center text-primary">
              <AppMark className="h-6 w-auto" />
            </span>
            <div className="rack-label text-lg">Simple Notation</div>
            <p className="max-w-prose text-sm text-muted-foreground">
              The same editor on desktop, Android, iOS, and the web — your `.sn` song
              files open in every version. Pick your platform; the QR code opens
              the same link on another device.
            </p>
          </div>

          {APP_DOWNLOAD_TARGETS.filter(
            (target): target is AppDownloadTarget & { url: string } =>
              target.url !== null
          ).map((target) => (
            <DownloadCard
              key={target.platform}
              target={target}
              isYourDevice={detected === target.platform}
              onEnlargeQr={() => setViewingQr(target)}
            />
          ))}

          <ComingSoonPanel
            targets={APP_DOWNLOAD_TARGETS.filter((target) => target.url === null)}
            detected={detected}
          />

          <p className="text-center text-xs text-muted-foreground">
            Simple Notation is free. Download links are configured per
            release — platforms under “Coming soon” will get their own
            download card above once published.
          </p>
        </div>
      </div>

      {viewingQr && (
        <QrViewer target={viewingQr} onClose={() => setViewingQr(null)} />
      )}
    </div>
  );
}
