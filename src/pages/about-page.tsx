import {
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  Link2Icon,
  MailIcon,
  PhoneIcon,
  ShieldCheckIcon,
  XIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { AppMark } from "@/components/site-header";
import { useContact } from "@/hooks/use-contact";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useOpenExternal } from "@/hooks/use-open-external";
import type { ContactInfo } from "@/lib/api";
import { APP_VERSION, EDITOR_SHELL, PRIVACY_POLICY_URL } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface ContactMethod {
  label: string;
  href: string;
  /** The raw value to put on the clipboard — the label minus any icon-only
   *  framing (e.g. "Facebook Page" isn't itself copyable, so this carries
   *  the URL separately). */
  copyValue: string;
  icon: LucideIcon;
}

/** Fallback shown until `useContact()` resolves — offline, unconfigured, or
 *  the backend hasn't set real values yet — same "degrade instead of
 *  erroring" idea as `support-page.tsx`'s `QrCard` `onError` fallback (there
 *  it's a missing image falling back to a generic icon; here it's placeholder
 *  text until `GET /api/contact` returns something better). */
const PLACEHOLDER_CONTACT_METHODS: ContactMethod[] = [
  {
    label: "Facebook Page",
    href: "https://www.facebook.com/profile.php?id=61572290254806",
    copyValue: "https://www.facebook.com/profile.php?id=61572290254806",
    icon: Link2Icon,
  },
  {
    label: "kamarehtha96@gmail.com",
    href: "kamarehtha96@gmail.com",
    copyValue: "kamarehtha96@gmail.com",
    icon: MailIcon,
  },
  // {
  //   label: "+95 9 xxx xxx xxx",
  //   href: "tel:+959xxxxxxxxx",
  //   copyValue: "+95 9 xxx xxx xxx",
  //   icon: PhoneIcon,
  // },
];

/** Turns a fetched `ContactInfo` into the same row shape the placeholder list
 *  above uses, dropping any field the backend left unset — `null`/`[]` is a
 *  valid "not configured yet" answer per the endpoint doc, not an error, so
 *  this filters rather than substituting more placeholder text into a
 *  partially-configured response. */
function contactMethodsFrom(contact: ContactInfo): ContactMethod[] {
  return [
    contact.facebookPage && {
      label: "Facebook Page",
      href: contact.facebookPage,
      copyValue: contact.facebookPage,
      icon: Link2Icon,
    },
    contact.email && {
      label: contact.email,
      href: `mailto:${contact.email}`,
      copyValue: contact.email,
      icon: MailIcon,
    },
    ...contact.phoneNumbers.map((number) => ({
      label: number,
      href: `tel:${number.replace(/[^\d+]/g, "")}`,
      copyValue: number,
      icon: PhoneIcon,
    })),
  ].filter((method): method is ContactMethod => Boolean(method));
}

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `editor-toolbar.tsx`'s ⋮ dropdown and the native File menu,
 *  same as `FeedbackPage`/`SupportPage`. No store; besides navigation, it
 *  calls `useOpenExternal()` for the Contact Us links below — see that
 *  hook's doc comment for why a plain `<a href>` can't be trusted to work
 *  inside the Tauri webview. */
export function AboutPage() {
  const navigate = useNavigate();
  const openExternal = useOpenExternal();
  const copyToClipboard = useCopyToClipboard();
  const contact = useContact();
  const onClose = () => navigate("/");

  const fetchedMethods = contact ? contactMethodsFrom(contact) : [];
  const contactMethods = fetchedMethods.length > 0 ? fetchedMethods : PLACEHOLDER_CONTACT_METHODS;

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

          {/* Permanent "Get the App" entry, counterpart to the web-only
              under-header banner (dismissible, web builds only): this row is
              reachable inside the installed app too, for getting the link on
              another platform. Internal navigation, unlike the external
              contact/privacy rows below it. */}
          <div className="rack-panel mt-4 flex flex-col gap-3 p-4">
            <div className="rack-label text-sm">Get the App</div>
            <button
              type="button"
              onClick={() => navigate("/download")}
              className="rack-inset flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground hover:text-primary"
            >
              <DownloadIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Desktop &amp; Android downloads</span>
              <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </button>
          </div>

          <div className="rack-panel mt-4 flex flex-col gap-3 p-4">
            <div className="rack-label text-sm">Contact Us</div>
            <div className="flex flex-col gap-2">
              {contactMethods.map(({ label, href, copyValue, icon: Icon }) => (
                <div
                  key={label}
                  className="rack-inset flex items-center gap-2 px-3 py-2 text-sm text-foreground"
                >
                  <a
                    href={href}
                    onClick={(e) => {
                      e.preventDefault();
                      void openExternal(href);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 hover:text-primary"
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="truncate">{label}</span>
                  </a>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="shrink-0"
                    title={`Copy ${label}`}
                    onClick={() => void copyToClipboard(copyValue, `${label} copied`)}
                  >
                    <CopyIcon className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="rack-panel mt-4 flex flex-col gap-3 p-4">
            <div className="rack-label text-sm">Legal</div>
            <a
              href={PRIVACY_POLICY_URL}
              onClick={(e) => {
                e.preventDefault();
                void openExternal(PRIVACY_POLICY_URL);
              }}
              className="rack-inset flex items-center gap-2 px-3 py-2 text-sm text-foreground hover:text-primary"
            >
              <ShieldCheckIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex-1">Privacy Policy</span>
              <ExternalLinkIcon className="size-3.5 shrink-0 text-muted-foreground" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
