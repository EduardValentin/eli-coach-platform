import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  DiscardCheckInFormAttachmentFilesUseCase,
  KeepUnfinishedCheckInFormResult,
  KeepUnfinishedCheckInFormUseCase,
  OwnCheckInFormReading,
  ReadOwnCheckInFormUseCase,
  ReadOwnUnfinishedCheckInFormUseCase,
  SendCheckInFormResult,
  SendCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { TellCoachFormSentUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/form-sent-notice";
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
import {
  keepUnfinishedCheckInFormRequestSchema,
  type OwnCheckInFormPageView,
  unfinishedFormRefusedSchema,
} from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";
import { readJsonRequestBody } from "~/shared/http/index.server";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

type OwnCheckInFormControllerOptions = {
  readOwnCheckInFormUseCase: ReadOwnCheckInFormUseCase;
  readOwnUnfinishedCheckInFormUseCase: ReadOwnUnfinishedCheckInFormUseCase;
  sendCheckInFormUseCase: SendCheckInFormUseCase;
  keepUnfinishedCheckInFormUseCase: KeepUnfinishedCheckInFormUseCase;
  discardCheckInFormAttachmentFilesUseCase: DiscardCheckInFormAttachmentFilesUseCase;
  tellCoachFormSentUseCase: Pick<TellCoachFormSentUseCase, "execute">;
  unitOfWork: UnitOfWork;
};

const REQUEST_MAX_BYTES = 64 * 1024;

const UNSTORED_HEADERS = { "Cache-Control": "private, no-store" };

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

  async loadOwnCheckInFormPage(
    args: LoaderFunctionArgs,
  ): Promise<ReturnType<typeof data<OwnCheckInFormPageView>>> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const reading = await this.options.readOwnCheckInFormUseCase.execute({
      authSubjectId: client.authSubjectId,
    });

    if (reading.status !== "form") {
      return data(
        { form: { state: "no-form" }, sendId: null, unfinished: null },
        { headers: UNSTORED_HEADERS },
      );
    }

    const own = await this.options.readOwnUnfinishedCheckInFormUseCase.execute({
      clientId: reading.clientId,
      sentForms: reading.sentForms.length,
      now: reading.now,
    });

    return data(
      {
        form: presentFacts(reading),
        sendId: own.sendId,
        unfinished: own.unfinished,
      },
      { headers: UNSTORED_HEADERS },
    );
  }

  async send(args: ActionFunctionArgs): Promise<Response> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const request = sendCheckInFormRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: REQUEST_MAX_BYTES,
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
    if (result.status === "sent") {
      await this.options.discardCheckInFormAttachmentFilesUseCase.execute(
        result.droppedFiles,
      );
      if (result.firstSend !== null) {
        await this.options.tellCoachFormSentUseCase.execute(result.firstSend);
      }
    }

    return answerTo(result);
  }

  async keepUnfinished(args: ActionFunctionArgs): Promise<Response> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const request = keepUnfinishedCheckInFormRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: REQUEST_MAX_BYTES,
      }),
    );

    if (!request.success) {
      return Response.json({ status: "malformed" }, { status: 400 });
    }

    const result = await this.options.unitOfWork(() =>
      this.options.keepUnfinishedCheckInFormUseCase.execute({
        authSubjectId: client.authSubjectId,
        sendId: request.data.sendId,
        draft: request.data.answers,
      }),
    );
    if (result.status === "kept") {
      await this.options.discardCheckInFormAttachmentFilesUseCase.execute(
        result.droppedFiles,
      );
    }

    return answerToKeeping(result);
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
    sentForms: reading.sentForms.map(({ weeklyCallId, planWeek, sentAt }) => ({
      weeklyCallId,
      planWeek,
      sentAt: sentAt.toISOString(),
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
    case "sent-elsewhere":
      return Response.json(
        checkInFormAlreadySentSchema.parse({
          status: "already-sent",
          nextSend: result.nextSend && presentNextSend(result.nextSend),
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

function answerToKeeping(result: KeepUnfinishedCheckInFormResult): Response {
  switch (result.status) {
    case "kept":
      return new Response(null, { status: 204 });
    case "already-sent":
      return refusedUnfinished({ status: "already-sent", httpStatus: 409 });
    case "no-form":
      return refusedUnfinished({ status: "unavailable", httpStatus: 409 });
    case "coaching-ended":
    case "no-client":
      return refusedUnfinished({ status: "unavailable", httpStatus: 403 });
  }
}

function refusedUnfinished(refusal: {
  status: "already-sent" | "unavailable";
  httpStatus: number;
}): Response {
  return Response.json(
    unfinishedFormRefusedSchema.parse({ status: refusal.status }),
    { status: refusal.httpStatus },
  );
}
