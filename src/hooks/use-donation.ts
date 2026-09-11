import { toast } from "sonner";

import { apiRequest } from "@/lib/api-client";
import {
  apiErrorToMessage,
  buildDonationFormData,
  type DonationPayload,
  type DonationResponse,
} from "@/lib/api";

/**
 * Submits `SupportPage`'s donation-confirmation form via `POST /api/donations`.
 * Same contract as `use-feedback.ts` (catch, toast, return a boolean), the one
 * difference being the request body: `buildDonationFormData` (`lib/api.ts`)
 * turns the payload into `multipart/form-data` because of the required
 * screenshot file, and `apiRequest` sends a `FormData` body as-is rather than
 * JSON-encoding it (see its doc comment in `lib/api-client.ts`).
 */
export function useDonation() {
  return async function submitDonation(payload: DonationPayload): Promise<boolean> {
    try {
      await apiRequest<DonationResponse>("/api/donations", {
        method: "POST",
        body: buildDonationFormData(payload),
      });
      return true;
    } catch (err) {
      toast.error(apiErrorToMessage(err));
      return false;
    }
  };
}
