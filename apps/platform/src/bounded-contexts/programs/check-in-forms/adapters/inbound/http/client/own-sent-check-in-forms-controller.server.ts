import { data, type LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  ListOwnSentCheckInFormsUseCase,
  ReadOwnSentCheckInFormUseCase,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { checkInFormIdSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-submission";
import type {
  OwnSentCheckInFormView,
  OwnSentCheckInFormsView,
} from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";

const UNSTORED_HEADERS = { "Cache-Control": "private, no-store" };

type OwnSentCheckInFormsControllerOptions = {
  listOwnSentCheckInFormsUseCase: ListOwnSentCheckInFormsUseCase;
  readOwnSentCheckInFormUseCase: ReadOwnSentCheckInFormUseCase;
};

export class OwnSentCheckInFormsController {
  constructor(private readonly options: OwnSentCheckInFormsControllerOptions) {}

  async loadOwnSentCheckInForms(
    args: LoaderFunctionArgs,
  ): Promise<OwnSentCheckInFormsView> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const moments = await this.options.listOwnSentCheckInFormsUseCase.execute({
      authSubjectId: client.authSubjectId,
    });

    return {
      forms: moments.map((moment) => ({
        id: moment.id,
        sentAt: moment.sentAt.toISOString(),
      })),
    };
  }

  async loadOwnSentCheckInForm(
    args: LoaderFunctionArgs,
    formId: string | undefined,
  ): Promise<ReturnType<typeof data<OwnSentCheckInFormView>>> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const id = checkInFormIdSchema.safeParse(formId);
    const reading = id.success
      ? await this.options.readOwnSentCheckInFormUseCase.execute({
          formId: id.data,
          authSubjectId: client.authSubjectId,
        })
      : null;

    if (reading?.status !== "form") {
      return data(
        { state: "not-found" },
        { status: 404, headers: UNSTORED_HEADERS },
      );
    }

    return data(
      {
        state: "form",
        sentAt: reading.sentAt.toISOString(),
        answers: reading.answers,
        files: reading.attachments,
      },
      { headers: UNSTORED_HEADERS },
    );
  }
}
