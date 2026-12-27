import type {
  CreateSwapGroupUseCase,
  DeleteSwapGroupUseCase,
  EditSwapGroupUseCase,
  ListSwapGroupsUseCase,
  SwapGroup,
  SwapGroupDraftProblems,
} from "~/bounded-contexts/programs/nutrition-library/domain/nutrition";
import {
  createBadRequestResponse,
  readJsonRequestBody,
} from "~/shared/http/index.server";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import {
  presentSwapGroup,
  swapGroupDeletedAnswerSchema,
  swapGroupNotFoundAnswerSchema,
  swapGroupProblemsAnswerSchema,
  swapGroupRequestSchema,
  swapGroupSavedAnswerSchema,
  type SwapGroupView,
} from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";
import { accessContext } from "~/bounded-contexts/access/public/session";

type SwapGroupLibraryControllerOptions = {
  listSwapGroupsUseCase: ListSwapGroupsUseCase;
  createSwapGroupUseCase: CreateSwapGroupUseCase;
  editSwapGroupUseCase: EditSwapGroupUseCase;
  deleteSwapGroupUseCase: DeleteSwapGroupUseCase;
};

// A group may name every food in the library.
const SWAP_GROUP_REQUEST_MAX_BYTES = 64 * 1024;

const idSchema = z.uuid();

export class SwapGroupLibraryController {
  constructor(private readonly options: SwapGroupLibraryControllerOptions) {}

  async list(
    args: LoaderFunctionArgs,
  ): Promise<{ swapGroups: SwapGroupView[] }> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const { swapGroups } = await this.options.listSwapGroupsUseCase.execute(
      coach.id,
    );

    return { swapGroups: swapGroups.map(presentSwapGroup) };
  }

  async create(args: ActionFunctionArgs): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const draft = await this.readDraft(args.request);

    if (!draft.success) {
      return this.unreadableResponse();
    }

    const result = await this.options.createSwapGroupUseCase.execute({
      ownerAccountId: coach.id,
      draft: draft.data,
    });

    switch (result.status) {
      case "created":
        return this.savedResponse(result.swapGroup);
      case "invalid":
        return this.problemsResponse(result.problems);
      case "failed":
        return this.serverErrorResponse();
    }
  }

  async edit(
    args: ActionFunctionArgs,
    swapGroupId: string | undefined,
  ): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const id = idSchema.safeParse(swapGroupId);

    if (!id.success) {
      return this.notFoundResponse();
    }

    const draft = await this.readDraft(args.request);

    if (!draft.success) {
      return this.unreadableResponse();
    }

    const result = await this.options.editSwapGroupUseCase.execute({
      ownerAccountId: coach.id,
      swapGroupId: id.data,
      draft: draft.data,
    });

    switch (result.status) {
      case "edited":
        return this.savedResponse(result.swapGroup);
      case "invalid":
        return this.problemsResponse(result.problems);
      case "not-found":
        return this.notFoundResponse();
      case "failed":
        return this.serverErrorResponse();
    }
  }

  async delete(
    args: ActionFunctionArgs,
    swapGroupId: string | undefined,
  ): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const id = idSchema.safeParse(swapGroupId);

    if (!id.success) {
      return this.notFoundResponse();
    }

    const result = await this.options.deleteSwapGroupUseCase.execute({
      ownerAccountId: coach.id,
      swapGroupId: id.data,
    });

    switch (result.status) {
      case "deleted":
        return Response.json(
          swapGroupDeletedAnswerSchema.parse({ status: "deleted" }),
        );
      case "not-found":
        return this.notFoundResponse();
      case "failed":
        return this.serverErrorResponse();
    }
  }

  private async readDraft(request: Request) {
    return swapGroupRequestSchema.safeParse(
      await readJsonRequestBody(request, {
        maxBytes: SWAP_GROUP_REQUEST_MAX_BYTES,
      }),
    );
  }

  private unreadableResponse(): Response {
    return createBadRequestResponse("The swap group could not be read.");
  }

  private savedResponse(swapGroup: SwapGroup): Response {
    return Response.json(
      swapGroupSavedAnswerSchema.parse({
        status: "saved",
        swapGroupId: swapGroup.id,
      }),
    );
  }

  private problemsResponse(problems: SwapGroupDraftProblems): Response {
    return Response.json(swapGroupProblemsAnswerSchema.parse({ problems }), {
      status: 422,
    });
  }

  private notFoundResponse(): Response {
    return Response.json(
      swapGroupNotFoundAnswerSchema.parse({ status: "not-found" }),
      { status: 404 },
    );
  }

  private serverErrorResponse(): Response {
    return new Response("Internal Server Error", { status: 500 });
  }
}
