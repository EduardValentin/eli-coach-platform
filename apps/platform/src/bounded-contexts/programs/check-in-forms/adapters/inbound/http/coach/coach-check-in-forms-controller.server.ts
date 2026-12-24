import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  FormExpectation,
  ReadClientCheckInFormsUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type {
  ClientCheckInFormsView,
  FormExpectationView,
} from "~/bounded-contexts/programs/check-in-forms/public/client-check-in-forms";

const clientIdSchema = z.uuid();

type CoachCheckInFormsControllerOptions = {
  readClientCheckInFormsUseCase: ReadClientCheckInFormsUseCase;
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
      })),
      expectation: this.presentExpectation(reading.expectation),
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
