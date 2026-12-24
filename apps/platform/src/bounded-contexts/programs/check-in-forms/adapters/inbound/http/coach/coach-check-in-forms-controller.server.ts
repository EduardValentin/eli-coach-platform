import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  FormExpectation,
  ReadClientCheckInFormsUseCase,
  ReadClientSentCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { checkInFormIdSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import type {
  ClientCheckInFormsView,
  ClientSentCheckInFormView,
  FormExpectationView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";

/** A form names its client in lower case, however the address spells the id. */
const clientIdSchema = z.uuid().transform((id) => id.toLowerCase());

type CoachCheckInFormsControllerOptions = {
  readClientCheckInFormsUseCase: ReadClientCheckInFormsUseCase;
  readClientSentCheckInFormUseCase: ReadClientSentCheckInFormUseCase;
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

  private presentExpectation(
    expectation: FormExpectation,
  ): FormExpectationView {
    return "day" in expectation
      ? { status: expectation.status, day: expectation.day.toIsoDate() }
      : expectation;
  }

  private notFoundResponse(): Response {
    return new Response("Not Found", { status: 404 });
  }
}
