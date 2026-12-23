import { appUrl } from "~/shared/http/base-path";

import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";
import { CHECK_IN_FORMS_API_PATHS } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { unfinishedFormRefusedSchema } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";

export type KeepOutcome = "kept" | "already-sent" | "unavailable" | "failed";

const KEPT_STATUS = 204;

const REFUSED_STATUSES: readonly number[] = [403, 409];

async function refusalOf(response: Response): Promise<KeepOutcome> {
  try {
    const refused = unfinishedFormRefusedSchema.safeParse(
      await response.json(),
    );

    return refused.success ? refused.data.status : "failed";
  } catch {
    return "failed";
  }
}

export async function keepUnfinishedForm(
  request: { sendId: string; answers: CheckInFormDraft },
  sending: "now" | "while-leaving",
): Promise<KeepOutcome> {
  let response: Response;
  try {
    response = await fetch(appUrl(CHECK_IN_FORMS_API_PATHS.unfinished), {
      body: JSON.stringify(request),
      headers: { "Content-Type": "application/json" },
      keepalive: sending === "while-leaving",
      method: "PUT",
    });
  } catch {
    return "failed";
  }

  if (response.status === KEPT_STATUS) return "kept";

  return REFUSED_STATUSES.includes(response.status)
    ? refusalOf(response)
    : "failed";
}
