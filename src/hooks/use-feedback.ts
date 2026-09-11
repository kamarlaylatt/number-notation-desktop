import { toast } from "sonner";

import { apiRequest } from "@/lib/api-client";
import { apiErrorToMessage, type FeedbackPayload, type FeedbackResponse } from "@/lib/api";

/**
 * Submits `FeedbackPage`'s form via `POST /api/feedback`. Follows the network
 * hook contract in `src/hooks/CLAUDE.md`: catches internally, toasts the
 * mapped error message on failure, and returns a boolean rather than
 * throwing — `FeedbackPage` only has to branch on the result to decide
 * whether to reset its form.
 */
export function useFeedback() {
  return async function submitFeedback(payload: FeedbackPayload): Promise<boolean> {
    try {
      await apiRequest<FeedbackResponse>("/api/feedback", { method: "POST", body: payload });
      return true;
    } catch (err) {
      toast.error(apiErrorToMessage(err));
      return false;
    }
  };
}
