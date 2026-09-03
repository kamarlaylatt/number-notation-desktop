import { useState } from "react";
import { HandCoinsIcon, QrCodeIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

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

  return (
    <div className="rack-panel flex flex-col items-center gap-2 p-4">
      <div className="rack-inset flex size-40 items-center justify-center overflow-hidden">
        {failed ? (
          <QrCodeIcon className="size-10 text-muted-foreground" />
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
 *  same as `AboutPage`. Static content only — no store, no hooks beyond
 *  navigation. The three QR codes in `SUPPORT_OPTIONS` are placeholders
 *  until the real photos are dropped into `public/qr/`; `QrCard` degrades to
 *  a generic icon tile rather than a broken-image glyph until each file
 *  exists. */
export function SupportPage() {
  const navigate = useNavigate();
  const onClose = () => navigate("/");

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
        <div className={cn(EDITOR_SHELL, "py-4")}>
          <div className="rack-panel flex flex-col gap-4 p-4">
            <div>
              <div className="font-medium">Support Simple Notation</div>
              <div className="text-sm text-muted-foreground">
                Simple Notation is developed independently. If it's been useful
                to you, scan one of the QR codes below with your banking app to
                help support its development. Thank you!
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SUPPORT_OPTIONS.map((option) => (
                <QrCard key={option.label} {...option} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
