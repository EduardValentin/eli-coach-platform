import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  FormExpectation,
  ReadClientCheckInFormsUseCase,
  ReadClientLatestSentCheckInFormUseCase,
  ReadClientSentCheckInFormUseCase,
  RecordCheckInFormOpeningUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { checkInFormIdSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import type {
  ClientCheckInFormsView,
  ClientLatestCheckInFormView,
  ClientSentCheckInFormView,
  FormExpectationView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";

/** A form names its client in lower case, however the address spells the id. */
const clientIdSchema = z.uuid().transform((id) => id.toLowerCase());

// A bodiless answer leaves React Router's fetch unread, and Chrome then cancels it.
const RECORDED_ANSWER = { status: "recorded" };

const UNSTORED_HEADERS = { "Cache-Control": "private, no-store" };

type CoachCheckInFormsControllerOptions = {
  readClientCheckInFormsUseCase: ReadClientCheckInFormsUseCase;
  readClientLatestSentCheckInFormUseCase: ReadClientLatestSentCheckInFormUseCase;
  readClientSentCheckInFormUseCase: ReadClientSentCheckInFormUseCase;
  recordCheckInFormOpeningUseCase: RecordCheckInFormOpeningUseCase;
};

export class CoachCheckInFormsController {
  constructor(private readonly options: CoachCheckInFormsControllerOptions) {}

  async loadClientCheckInForms(
    args: LoaderFunctionArgs,
    clientId: string,
  ): Promise<ClientCheckInFormsView> {
    args.context.get(accessContext).requirePortalAccess("COACH");
    const target = clientIdSchema.safeParse(clientId);
    if (!target.success) {
      throw this.notFoundResponse();
    }

    const reading = await this.options.readClientCheckInFormsUseCase.execute({
      clientId: target.data,
    });
    if (reading.status === "unknown-client") {
      throw this.notFoundResponse();
    }

    return {
      forms: reading.forms.map((form) => ({
        id: form.id,
        sentAt: form.sentAt.toISOString(),
        isNew: form.coachOpenedAt === null,
        reportsPain: form.pain,
      })),
      expectation: this.presentExpectation(reading.expectation),
    };
  }

  async loadClientCheckInForm(
    args: LoaderFunctionArgs,
    form: { clientId: string; formId: string | undefined },
  ): Promise<ClientSentCheckInFormView> {
    args.context.get(accessContext).requirePortalAccess("COACH");
    const clientId = clientIdSchema.safeParse(form.clientId);
    const formId = checkInFormIdSchema.safeParse(form.formId);
    if (!clientId.success || !formId.success) {
      return { state: "not-found" };
    }

    const reading = await this.options.readClientSentCheckInFormUseCase.execute(
      { clientId: clientId.data, formId: formId.data },
    );

    return reading.status === "not-found"
      ? { state: "not-found" }
      : {
          state: "form",
          sentAt: reading.sentAt.toISOString(),
          answers: reading.answers,
          files: reading.attachments,
        };
  }

  async loadClientLatestCheckInForm(
    args: LoaderFunctionArgs,
  ): Promise<Response> {
    args.context.get(accessContext).requirePortalAccess("COACH");
    const clientId = clientIdSchema.safeParse(args.params.clientId);
    if (!clientId.success) {
      return this.notFoundResponse();
    }

    const reading =
      await this.options.readClientLatestSentCheckInFormUseCase.execute({
        clientId: clientId.data,
      });

    switch (reading.status) {
      case "unknown-client":
        return this.notFoundResponse();
      case "none-sent":
        return this.latestFormResponse({ state: "none-sent" });
      case "form":
        return this.latestFormResponse({
          state: "form",
          formId: reading.formId,
          sentAt: reading.sentAt.toISOString(),
          answers: reading.answers,
          files: reading.attachments,
        });
    }
  }

  async recordOpening(args: ActionFunctionArgs): Promise<Response> {
    args.context.get(accessContext).requirePortalAccess("COACH");
    const clientId = clientIdSchema.safeParse(args.params.clientId);
    const formId = checkInFormIdSchema.safeParse(args.params.formId);
    if (!clientId.success || !formId.success) {
      return this.notFoundResponse();
    }

    const result = await this.options.recordCheckInFormOpeningUseCase.execute({
      clientId: clientId.data,
      formId: formId.data,
    });

    switch (result.status) {
      case "recorded":
        return Response.json(RECORDED_ANSWER);
      case "not-found":
        return this.notFoundResponse();
      case "not-recorded":
        return new Response("Internal Server Error", { status: 500 });
    }
  }

  private presentExpectation(
    expectation: FormExpectation,
  ): FormExpectationView {
    return "day" in expectation
      ? { status: expectation.status, day: expectation.day.toIsoDate() }
      : expectation;
  }

  private latestFormResponse(view: ClientLatestCheckInFormView): Response {
    return Response.json(view, { headers: UNSTORED_HEADERS });
  }

  private notFoundResponse(): Response {
    return new Response("Not Found", { status: 404 });
  }
}
