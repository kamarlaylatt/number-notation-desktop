import { useState } from "react";
import { MessageSquareIcon, XIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { EDITOR_SHELL } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Full-viewport "page" (see src/pages/CLAUDE.md's page-vs-overlay test),
 *  reached from `SiteHeader`'s message icon. The form is local `useState`,
 *  not store-backed — this is scratch UI state, not song-draft data, so it
 *  doesn't go through `useSongActions`/undo-redo the way a song field would.
 *
 *  The submit handler is a stub: how feedback actually leaves the device
 *  (mailto:, a remote endpoint, something else) is an open decision, and
 *  each option has different infra cost — a remote endpoint in particular
 *  needs `tauri-plugin-http` plus loosening `tauri.conf.json`'s CSP
 *  `connect-src` (currently `'self' ipc: http://ipc.localhost` only, no
 *  external hosts). Wire the real submission into `handleSubmit` once that's
 *  decided; nothing else on this page should need to change.
 */
export function FeedbackPage() {
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onClose = () => navigate("/");

  const handleSubmit = async () => {
    if (!message.trim()) return;
    setSubmitting(true);
    try {
      // TODO: replace with the real delivery mechanism (see doc comment above).
      await new Promise((resolve) => setTimeout(resolve, 300));
      toast.success("Thanks for the feedback!");
      setMessage("");
      setEmail("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="rack-brushed border-b border-border bg-card pt-[var(--safe-top)]">
        <div className={cn(EDITOR_SHELL, "flex items-center justify-between gap-2 py-3")}>
          <div className="rack-label flex items-center gap-2 text-[0.9375rem]">
            <MessageSquareIcon className="size-4" />
            Feedback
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
              <div className="font-medium">Send Feedback</div>
              <div className="text-sm text-muted-foreground">
                Found a bug, or have an idea for a feature? Let us know.
              </div>
            </div>

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What's on your mind?"
              rows={6}
              aria-label="Feedback message"
              className="rack-inset w-full resize-none px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional, if you'd like a reply)"
              aria-label="Email (optional)"
              className="rack-inset w-full px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <Button
              onClick={handleSubmit}
              disabled={!message.trim() || submitting}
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
