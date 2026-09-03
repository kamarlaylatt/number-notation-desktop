import { Link2Icon, MailIcon, PhoneIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AppMark } from "@/components/site-header";
import { useOpenExternal } from "@/hooks/use-open-external";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

// Kept in sync with `package.json`'s `version` and `tauri.conf.json`'s
// `version` by hand, the same way the product name is kept in sync across
// its five call sites (root CLAUDE.md) — there's no build-time injection of
// either today.
const APP_VERSION = "0.1.0";

interface ContactMethod {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Placeholder values — swap in the real Facebook page URL, support email,
 *  and phone number(s) here once they're decided, same "ship the layout
 *  ahead of the real content" idea as `SUPPORT_OPTIONS` in
 *  support-page.tsx (there it's a missing image falling back to a generic
 *  icon; here it's just literal placeholder text until replaced). */
const CONTACT_METHODS: ContactMethod[] = [
  { label: "Facebook Page", href: "https://facebook.com/", icon: Link2Icon },
  { label: "info@example.com", href: "mailto:info@example.com", icon: MailIcon },
  { label: "+95 9 xxx xxx xxx", href: "tel:+959xxxxxxxxx", icon: PhoneIcon },
];

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `editor-toolbar.tsx`'s ⋮ dropdown and the native File menu,
 *  same as `FeedbackPage`/`SupportPage`. No store; besides navigation, it
 *  calls `useOpenExternal()` for the Contact Us links below — see that
 *  hook's doc comment for why a plain `<a href>` can't be trusted to work
 *  inside the Tauri webview. */
export function AboutPage() {
  const navigate = useNavigate();
  const openExternal = useOpenExternal();
  const onClose = () => navigate("/");

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label text-[0.9375rem]">About</div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} title="Close">
            <XIcon className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className={cn(EDITOR_SHELL, "py-4")}>
          <div className="rack-panel flex flex-col items-center gap-3 p-6 text-center">
            <span className="rack-inset flex size-14 items-center justify-center text-primary">
              <AppMark className="h-6 w-auto" />
            </span>
            <div>
              <div className="rack-label text-lg">Simple Notation</div>
              <div className="text-sm text-muted-foreground">Version {APP_VERSION}</div>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              A chord-chart editor for number notation — write songs as scale
              degrees, assemble them from reusable sections, and export to
              PDF or plain text. Runs on desktop and Android.
            </p>
          </div>

          <div className="rack-panel mt-4 flex flex-col gap-3 p-4">
            <div className="rack-label text-sm">Contact Us</div>
            <div className="flex flex-col gap-2">
              {CONTACT_METHODS.map(({ label, href, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  onClick={(e) => {
                    e.preventDefault();
                    void openExternal(href);
                  }}
                  className="rack-inset flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:text-primary"
                >
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  {label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
