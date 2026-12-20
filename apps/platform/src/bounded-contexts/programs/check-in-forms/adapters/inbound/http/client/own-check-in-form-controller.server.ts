import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  OwnCheckInFormReading,
  ReadOwnCheckInFormUseCase,
  SendCheckInFormResult,
  SendCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import {
  checkInFormAlreadySentSchema,
  checkInFormProblemsSchema,
  checkInFormSentSchema,
  sendCheckInFormRequestSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import {
  presentNextSend,
  type OwnCheckInFormView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { readJsonRequestBody } from "~/shared/http/index.server";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type OwnCheckInFormControllerOptions = {
  readOwnCheckInFormUseCase: ReadOwnCheckInFormUseCase;
  sendCheckInFormUseCase: SendCheckInFormUseCase;
  unitOfWork: UnitOfWork;
};

const SEND_REQUEST_MAX_BYTES = 64 * 1024;

export class OwnCheckInFormController {
  constructor(private readonly options: OwnCheckInFormControllerOptions) {}

  async loadOwnCheckInForm(
    args: LoaderFunctionArgs,
  ): Promise<OwnCheckInFormView> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const reading = await this.options.readOwnCheckInFormUseCase.execute({
      authSubjectId: client.authSubjectId,
    });

    return reading.status === "form"
      ? presentFacts(reading)
      : { state: "no-form" };
  }

  async send(args: ActionFunctionArgs): Promise<Response> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const request = sendCheckInFormRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: SEND_REQUEST_MAX_BYTES,
      }),
    );

    if (!request.success) {
      return Response.json({ status: "malformed" }, { status: 400 });
    }

    const result = await this.options.unitOfWork(() =>
      this.options.sendCheckInFormUseCase.execute({
        authSubjectId: client.authSubjectId,
        sendId: request.data.sendId,
        timeZone: request.data.timeZone,
        draft: request.data.answers,
        attachmentIds: request.data.attachments,
      }),
    );

    return answerTo(result);
  }
}

function presentFacts(
  reading: Extract<OwnCheckInFormReading, { status: "form" }>,
): OwnCheckInFormView {
  return {
    state: "form",
    now: reading.now.toISOString(),
    dayOne: reading.dayOne.toISOString(),
    nextWeeklyCall: reading.nextWeeklyCall && {
      id: reading.nextWeeklyCall.id,
      startsAt: reading.nextWeeklyCall.startsAt.toISOString(),
    },
    sentForms: reading.sentForms.map(({ weeklyCallId, planWeek }) => ({
      weeklyCallId,
      planWeek,
    })),
  };
}

function answerTo(result: SendCheckInFormResult): Response {
  switch (result.status) {
    case "sent":
      return Response.json(checkInFormSentSchema.parse({ status: "sent" }));
    case "invalid":
      return Response.json(
        checkInFormProblemsSchema.parse({
          status: "invalid",
          problems: result.problems,
          attachmentsProblem: result.attachmentsProblem,
        }),
        { status: 422 },
      );
    case "already-sent":
      return Response.json(
        checkInFormAlreadySentSchema.parse({
          status: "already-sent",
          nextSend: presentNextSend(result.nextSend),
        }),
        { status: 409 },
      );
    case "no-form":
      return Response.json({ status: "no-form" }, { status: 409 });
    case "coaching-ended":
    case "no-client":
      return Response.json({ status: "refused" }, { status: 403 });
  }
}
