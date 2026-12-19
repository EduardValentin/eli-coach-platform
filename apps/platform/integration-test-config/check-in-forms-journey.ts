import { randomUUID } from "node:crypto";

import { CHECK_IN_FORMS_API_PATHS } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import type { AccountSession, PlatformRig } from "./platform-rig";
import { SIGNED_OUT } from "./training-programs-journey";

type Requester = AccountSession | typeof SIGNED_OUT;

export type CheckInFormAnswersBody = {
  overallFeeling: unknown;
  energy: unknown;
  sleep: unknown;
  sessionsDone: unknown;
  wentWell: unknown;
  wasHard: unknown;
  pain: unknown;
  painWhere: unknown;
  painWhen: unknown;
  nutritionEase: unknown;
  nutritionComment: unknown;
  anythingElse: unknown;
};

export type CheckInFormSendBody = {
  sendId: string;
  timeZone: unknown;
  answers: Partial<CheckInFormAnswersBody>;
} & Record<string, unknown>;

export type CheckInFormRow = {
  clientId: string;
  programId: string;
  sendId: string;
  sentAt: Date;
  planWeek: number;
  weeklyCallId: string | null;
  overallFeeling: number;
  energy: number;
  sleep: number;
  sessionsDone: number;
  wentWell: string;
  wasHard: string;
  pain: boolean;
  painWhere: string | null;
  painWhen: string | null;
  nutritionEase: number;
  nutritionComment: string | null;
  anythingElse: string | null;
};

export const VALID_ANSWERS: CheckInFormAnswersBody = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: 3,
  wentWell: "Kept every session.",
  wasHard: "Sleep on Tuesday.",
  pain: false,
  painWhere: "",
  painWhen: "",
  nutritionEase: 4,
  nutritionComment: "",
  anythingElse: "",
};

/**
 * A client's check-in form sends, made through the request her form sends,
 * and the forms they leave stored.
 */
export class CheckInFormsJourney {
  constructor(private readonly rig: PlatformRig) {}

  /** A send whose body is written as given, or as JSON when it is not text. */
  send(
    requester: Requester,
    body: CheckInFormSendBody | string,
  ): Promise<Response> {
    const init: RequestInit = {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    };

    if (requester === SIGNED_OUT) {
      return this.rig.suite.request(
        new Request(
          this.rig.suite.url(CHECK_IN_FORMS_API_PATHS.submissions),
          init,
        ),
      );
    }

    return this.rig.requestAs(
      requester,
      CHECK_IN_FORMS_API_PATHS.submissions,
      init,
    );
  }

  /** A send of twelve valid answers in UTC, with a send identity of its own. */
  validSend(overrides: Partial<CheckInFormSendBody> = {}): CheckInFormSendBody {
    return {
      sendId: randomUUID(),
      timeZone: "UTC",
      answers: VALID_ANSWERS,
      ...overrides,
    };
  }

  sentRowsOf(clientId: string): Promise<CheckInFormRow[]> {
    return this.rig.suite.postgres.queryRows<CheckInFormRow>({
      sql: `select client_id as "clientId", program_id as "programId",
          send_id as "sendId", sent_at as "sentAt", plan_week as "planWeek",
          weekly_call_id as "weeklyCallId",
          overall_feeling as "overallFeeling", energy, sleep,
          sessions_done as "sessionsDone", went_well as "wentWell",
          was_hard as "wasHard", pain, pain_where as "painWhere",
          pain_when as "painWhen", nutrition_ease as "nutritionEase",
          nutrition_comment as "nutritionComment",
          anything_else as "anythingElse"
        from app.check_in_forms
        where client_id = $1
        order by sent_at`,
      values: [clientId],
    });
  }
}
