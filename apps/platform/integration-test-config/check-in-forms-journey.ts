import { randomUUID } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { UNSAFE_decodeViaTurboStream } from "react-router";

import {
  CHECK_IN_FORMS_API_PATHS,
  checkInFormAttachmentPath,
  CLIENT_CHECK_IN_FORM_PATH,
  CLIENT_SENT_CHECK_IN_FORMS_PATH,
  coachCheckInFormOpeningPath,
  coachCheckInFormPath,
  coachLatestCheckInFormPath,
  sentCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import type { ClientCheckInFormsView } from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";
import type { OwnCheckInFormPageView } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";

import type { ExerciseLibraryJourney } from "./exercise-library-journey";
import {
  COACH_SESSION,
  type AccountSession,
  type PlatformRig,
} from "./platform-rig";
import {
  stripeSubscriptionObject,
  type SubscriptionLifecycleJourney,
} from "./subscription-lifecycle-journey";
import { SECOND_PURCHASE, type Visitor } from "./subscriptions-journey";
import {
  BACK_SQUAT,
  beginnerPlan,
  clientSessionOf,
  SIGNED_OUT,
  type TrainingProgramsJourney,
} from "./training-programs-journey";
import { toUnixSeconds } from "./wire-mock/expectations/stripe-api";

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
  attachments?: unknown;
} & Record<string, unknown>;

export type UnfinishedCheckInFormBody = {
  sendId: unknown;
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

export type AttachmentUpload = {
  /** The id her browser made for this pick; a new one when not given. */
  attachmentId?: string;
  sendId: string;
  name: string;
  type: string;
  bytes: Uint8Array;
};

export type CheckInFormAttachmentRow = {
  id: string;
  clientId: string;
  sendId: string;
  formId: string | null;
  position: number | null;
  kind: string;
  fileName: string;
  sizeBytes: number;
  storedAt: Date;
  storageKey: string;
  keyId: string;
};

export type UnfinishedCheckInFormRow = {
  clientId: string;
  sendId: string;
  answers: CheckInFormAnswersBody;
  changedAt: Date;
};

const ATTACHMENTS_FOLDER = "check-in-forms";

const FORM_PAGE_ROUTE = "/pages/check-in-form/check-in-form";
const COACH_CLIENT_PAGE_ROUTE = "/pages/client/client";

export const MARIA: Visitor = {
  email: "maria.check-in-forms@example.com",
  firstName: "Maria",
  gender: "female",
  lastName: "Ionescu",
};

export const MARIA_OWN = clientSessionOf(MARIA);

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
    return this.post(requester, CHECK_IN_FORMS_API_PATHS.submissions, {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
  }

  /** The save her form makes in the background, its body written as given or as JSON. */
  keepUnfinished(
    requester: Requester,
    body: UnfinishedCheckInFormBody | string,
  ): Promise<Response> {
    return this.post(requester, CHECK_IN_FORMS_API_PATHS.unfinished, {
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "PUT",
    });
  }

  /** The send identity her form's page gives her; fails when she has no form. */
  async formSendIdOf(requester: Requester): Promise<string> {
    const { sendId } = await this.formPageOf(requester);
    if (sendId === null) {
      throw new Error("Her form's page gives no send identity.");
    }

    return sendId;
  }

  /** The data request her browser makes when she moves to her form's page. */
  openFormData(requester: Requester): Promise<Response> {
    return this.post(requester, `${CLIENT_CHECK_IN_FORM_PATH}.data`, {
      method: "GET",
    });
  }

  /** What her form's page is given, read as her browser reads it. */
  async formPageOf(requester: Requester): Promise<OwnCheckInFormPageView> {
    return pageDataIn<OwnCheckInFormPageView>(
      await this.openFormData(requester),
      FORM_PAGE_ROUTE,
    );
  }

  /** The data request the coach's browser makes when they move to a client's page. */
  openClientPageData(
    requester: Requester,
    clientId: string,
  ): Promise<Response> {
    return this.post(requester, `/coach/clients/${clientId}.data`, {
      method: "GET",
    });
  }

  /** Her check-in forms in the data of her page, read as the coach's browser reads it. */
  async clientFormsIn(response: Response): Promise<ClientCheckInFormsView> {
    const page = await pageDataIn<{ checkInForms: ClientCheckInFormsView }>(
      response,
      COACH_CLIENT_PAGE_ROUTE,
    );

    return page.checkInForms;
  }

  /** The request her form makes when she adds one file. */
  addAttachment(
    requester: Requester,
    upload: AttachmentUpload,
  ): Promise<Response> {
    const form = new FormData();
    form.set("attachmentId", upload.attachmentId ?? randomUUID());
    form.set("sendId", upload.sendId);
    form.set(
      "file",
      new File([new Uint8Array(upload.bytes)], upload.name, {
        type: upload.type,
      }),
    );

    return this.postToAttachments(requester, { body: form });
  }

  /** Adds one file and answers its id, failing unless it was added. */
  async addedAttachmentId(
    requester: Requester,
    upload: AttachmentUpload,
  ): Promise<string> {
    const response = await this.addAttachment(requester, upload);
    if (response.status !== 201) {
      throw new Error(`Adding answered ${response.status}.`);
    }

    return (await response.json()).attachment.id;
  }

  /** The request that opens one file, as her form's link makes it. */
  openAttachment(
    requester: Requester,
    attachmentId: string,
  ): Promise<Response> {
    return this.post(requester, checkInFormAttachmentPath(attachmentId), {
      method: "GET",
    });
  }

  /** The request her form makes when she removes one file. */
  removeAttachment(
    requester: Requester,
    attachmentId: string,
  ): Promise<Response> {
    return this.post(requester, checkInFormAttachmentPath(attachmentId), {
      method: "DELETE",
    });
  }

  /** A request to the add address with a body written as given. */
  postToAttachments(
    requester: Requester,
    init: Omit<RequestInit, "method">,
  ): Promise<Response> {
    return this.post(requester, CHECK_IN_FORMS_API_PATHS.attachments, {
      ...init,
      method: "POST",
    });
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

  /** The request her browser makes to open the list of her sent forms. */
  openSentForms(requester: Requester): Promise<Response> {
    return this.post(requester, CLIENT_SENT_CHECK_IN_FORMS_PATH, {
      method: "GET",
    });
  }

  /** The request her browser makes to open one form she sent. */
  openSentForm(requester: Requester, formId: string): Promise<Response> {
    return this.post(requester, sentCheckInFormPath(formId), {
      method: "GET",
    });
  }

  /** The data request her browser makes when she moves to one form she sent. */
  openSentFormData(requester: Requester, formId: string): Promise<Response> {
    return this.post(requester, `${sentCheckInFormPath(formId)}.data`, {
      method: "GET",
    });
  }

  /** The request the coach's browser makes to open one form a client sent. */
  openClientsForm(
    requester: Requester,
    form: { clientId: string; formId: string },
  ): Promise<Response> {
    return this.post(requester, coachCheckInFormPath(form), { method: "GET" });
  }

  /** The data request the coach's browser makes when they move to that form. */
  openClientsFormData(
    requester: Requester,
    form: { clientId: string; formId: string },
  ): Promise<Response> {
    return this.post(requester, `${coachCheckInFormPath(form)}.data`, {
      method: "GET",
    });
  }

  /** The request the coach's browser makes once that form's page is shown. */
  recordOpening(
    requester: Requester,
    form: { clientId: string; formId: string },
  ): Promise<Response> {
    return this.post(requester, coachCheckInFormOpeningPath(form), {
      method: "POST",
    });
  }

  /** The latest form a client sent, read at its bare address. */
  readClientsLatestForm(
    requester: Requester,
    clientId: string,
  ): Promise<Response> {
    return this.post(requester, coachLatestCheckInFormPath(clientId), {
      method: "GET",
    });
  }

  /** The data request the coach's browser makes to read the latest form a client sent. */
  readClientsLatestFormData(
    requester: Requester,
    clientId: string,
  ): Promise<Response> {
    return this.post(
      requester,
      `${coachLatestCheckInFormPath(clientId)}.data`,
      { method: "GET" },
    );
  }

  /** The moment stored as the coach's first opening of a form, or null while there is none. */
  async coachOpenedAtOf(formId: string): Promise<Date | null> {
    const rows = await this.rig.suite.postgres.queryRows<{
      coachOpenedAt: Date | null;
    }>({
      sql: `select coach_opened_at as "coachOpenedAt"
        from app.check_in_forms
        where id = $1`,
      values: [formId],
    });
    const form = rows[0];
    if (!form) throw new Error("The form is not stored.");

    return form.coachOpenedAt;
  }

  /** The ids in the list page's row links, top to bottom. */
  sentFormIdsListedIn(page: string): string[] {
    const rowLink = new RegExp(
      `href="${CLIENT_SENT_CHECK_IN_FORMS_PATH}/([^"?#]+)"`,
      "g",
    );

    return [...page.matchAll(rowLink)].map(([, id]) => id ?? "");
  }

  attachmentRowsOf(clientId: string): Promise<CheckInFormAttachmentRow[]> {
    return this.rig.suite.postgres.queryRows<CheckInFormAttachmentRow>({
      sql: `select id, client_id as "clientId", send_id as "sendId",
          form_id as "formId", position, kind, file_name as "fileName",
          size_bytes as "sizeBytes", stored_at as "storedAt",
          storage_key as "storageKey", key_id as "keyId"
        from app.check_in_form_attachments
        where client_id = $1
        order by stored_at, id`,
      values: [clientId],
    });
  }

  async storedAttachmentFileOf(
    row: CheckInFormAttachmentRow,
  ): Promise<Buffer | null> {
    return readFile(join(this.rig.suite.mediaRoot(), row.storageKey)).catch(
      whenMissing(null),
    );
  }

  /** The file behind a record goes, as the in-memory store loses it on a restart. */
  async loseStoredAttachmentFile(row: CheckInFormAttachmentRow): Promise<void> {
    await rm(join(this.rig.suite.mediaRoot(), row.storageKey));
  }

  async storedAttachmentFileCountOf(clientId: string): Promise<number> {
    const files = await readdir(
      join(this.rig.suite.mediaRoot(), clientId, ATTACHMENTS_FOLDER),
      { withFileTypes: true },
    ).catch(whenMissing([]));

    return files.filter((file) => file.isFile()).length;
  }

  /** The files tied to the form stored under this send identity, in their order. */
  attachmentsOfForm(sendId: string): Promise<CheckInFormAttachmentRow[]> {
    return this.rig.suite.postgres.queryRows<CheckInFormAttachmentRow>({
      sql: `select attachment.id, attachment.client_id as "clientId",
          attachment.send_id as "sendId", attachment.form_id as "formId",
          attachment.position, attachment.kind,
          attachment.file_name as "fileName",
          attachment.size_bytes as "sizeBytes",
          attachment.stored_at as "storedAt",
          attachment.storage_key as "storageKey", attachment.key_id as "keyId"
        from app.check_in_form_attachments attachment
        join app.check_in_forms form on form.id = attachment.form_id
        where form.send_id = $1
        order by attachment.position`,
      values: [sendId],
    });
  }

  /** The ids of the forms she sent, newest first. */
  async sentFormIdsNewestFirstOf(clientId: string): Promise<string[]> {
    const rows = await this.rig.suite.postgres.queryRows<{ id: string }>({
      sql: `select id from app.check_in_forms
        where client_id = $1
        order by sent_at desc`,
      values: [clientId],
    });

    return rows.map(({ id }) => id);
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

  /** Puts her files under a send identity no unfinished form has, as the files of an earlier form are left. */
  async moveAttachmentsUnder(moving: {
    attachmentIds: readonly string[];
    sendId: string;
  }): Promise<void> {
    await this.rig.suite.postgres.executeSql({
      sql: `update app.check_in_form_attachments
        set send_id = $1
        where id = any($2::uuid[])`,
      values: [moving.sendId, moving.attachmentIds],
    });
  }

  /** Her unfinished form as it is stored, or null when she has none. */
  async unfinishedFormRowOf(
    clientId: string,
  ): Promise<UnfinishedCheckInFormRow | null> {
    const rows =
      await this.rig.suite.postgres.queryRows<UnfinishedCheckInFormRow>({
        sql: `select client_id as "clientId", send_id as "sendId", answers,
          changed_at as "changedAt"
        from app.unfinished_check_in_forms
        where client_id = $1`,
        values: [clientId],
      });

    return rows[0] ?? null;
  }

  /** Stores an unfinished form as given, in place of the one she has. */
  async seedUnfinishedForm(row: UnfinishedCheckInFormRow): Promise<void> {
    await this.rig.suite.postgres.executeSql({
      sql: `insert into app.unfinished_check_in_forms
          (client_id, send_id, answers, changed_at)
        values ($1, $2, $3::jsonb, $4)
        on conflict (client_id) do update
          set send_id = excluded.send_id, answers = excluded.answers,
            changed_at = excluded.changed_at`,
      values: [
        row.clientId,
        row.sendId,
        JSON.stringify(row.answers),
        row.changedAt,
      ],
    });
  }

  private post(
    requester: Requester,
    path: string,
    init: RequestInit,
  ): Promise<Response> {
    if (requester === SIGNED_OUT) {
      return this.rig.suite.request(
        new Request(this.rig.suite.url(path), init),
      );
    }

    return this.rig.requestAs(requester, path, init);
  }
}

/** Ana's beginner plan published at the given instant, and Maria's published beside it. */
export async function anaAndMariaPublished(
  programs: TrainingProgramsJourney,
  library: ExerciseLibraryJourney,
  publishedAt: Date,
): Promise<{ anasClientId: string; mariasClientId: string }> {
  const squat = await library.createAccepted(COACH_SESSION, BACK_SQUAT);
  const anasClientId = await programs.beginnerPlanPublishedOn(
    publishedAt,
    beginnerPlan(squat.id),
  );
  const mariasClientId = await programs.publishedReadingClient(
    MARIA_OWN,
    beginnerPlan(squat.id),
    { visitor: MARIA, purchase: SECOND_PURCHASE },
  );

  return { anasClientId, mariasClientId };
}

/** Her subscription ends now, so her coaching has ended. */
export async function endAnasCoaching(
  rig: PlatformRig,
  lifecycle: SubscriptionLifecycleJourney,
): Promise<void> {
  const response = await lifecycle.deliverEvent({
    id: "evt_check_in_forms_coaching_ended",
    type: "customer.subscription.deleted",
    object: stripeSubscriptionObject({
      status: "canceled",
      ended_at: toUnixSeconds(rig.now()),
    }),
  });

  if (response.status !== 200) {
    throw new Error(
      `Ending her coaching answered ${response.status}: ${await response.text()}`,
    );
  }
}

/** Fails the arrangement, with the answer's body, unless it has this status. */
export async function expectStatus(
  pending: Promise<Response>,
  status: number,
): Promise<void> {
  const response = await pending;

  if (response.status !== status) {
    throw new Error(
      `Expected ${status}, answered ${response.status}: ${await response.text()}`,
    );
  }
}

async function pageDataIn<T>(
  response: Response,
  pageRoute: string,
): Promise<T> {
  if (response.status !== 200 || response.body === null) {
    throw new Error(`Opening the page's data answered ${response.status}.`);
  }

  const decoded = await UNSAFE_decodeViaTurboStream(response.body, globalThis);
  await decoded.done;
  const routes = decoded.value as Record<string, { data?: unknown }>;
  const page = Object.entries(routes).find(([routeId]) =>
    routeId.endsWith(pageRoute),
  )?.[1];
  if (page?.data === undefined) {
    throw new Error(`No data for ${pageRoute}: ${JSON.stringify(routes)}`);
  }

  return page.data as T;
}

function whenMissing<T>(fallback: T): (error: unknown) => T {
  return (error) => {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }

    return fallback;
  };
}
