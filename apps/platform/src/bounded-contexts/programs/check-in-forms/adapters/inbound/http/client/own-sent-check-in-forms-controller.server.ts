import type { LoaderFunctionArgs } from "react-router";

import { accessContext } from "~/bounded-contexts/access/public/session";
import type { ListOwnSentCheckInFormsUseCase } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type { OwnSentCheckInFormsView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";

type OwnSentCheckInFormsControllerOptions = {
  listOwnSentCheckInFormsUseCase: ListOwnSentCheckInFormsUseCase;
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
}
