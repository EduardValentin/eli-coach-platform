import type {
  CreateOwnFormulaUseCase,
  DeleteOwnFormulaUseCase,
  EditOwnFormulaUseCase,
  OwnFormula,
  OwnFormulaDraftProblems,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  createBadRequestResponse,
  readJsonRequestBody,
} from "~/shared/http/index.server";
import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";

import {
  presentOwnFormula,
  ownFormulaDeletedAnswerSchema,
  ownFormulaNotFoundAnswerSchema,
  ownFormulaProblemsAnswerSchema,
  ownFormulaRequestSchema,
  ownFormulaSavedAnswerSchema,
} from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import { accessContext } from "~/bounded-contexts/access/public/session";

type OwnFormulasControllerOptions = {
  createOwnFormulaUseCase: CreateOwnFormulaUseCase;
  editOwnFormulaUseCase: EditOwnFormulaUseCase;
  deleteOwnFormulaUseCase: DeleteOwnFormulaUseCase;
};

const OWN_FORMULA_REQUEST_MAX_BYTES = 4 * 1024;

const idSchema = z.uuid();

export class OwnFormulasController {
  constructor(private readonly options: OwnFormulasControllerOptions) {}

  async create(args: ActionFunctionArgs): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const draft = await this.readDraft(args.request);

    if (!draft.success) {
      return this.unreadableResponse();
    }

    const result = await this.options.createOwnFormulaUseCase.execute({
      ownerAccountId: coach.id,
      draft: draft.data,
    });

    switch (result.status) {
      case "created":
        return this.savedResponse(result.formula);
      case "invalid":
        return this.problemsResponse(result.problems);
      case "failed":
        return this.serverErrorResponse();
    }
  }

  async edit(
    args: ActionFunctionArgs,
    formulaId: string | undefined,
  ): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const id = idSchema.safeParse(formulaId);

    if (!id.success) {
      return this.notFoundResponse();
    }

    const draft = await this.readDraft(args.request);

    if (!draft.success) {
      return this.unreadableResponse();
    }

    const result = await this.options.editOwnFormulaUseCase.execute({
      ownerAccountId: coach.id,
      formulaId: id.data,
      draft: draft.data,
    });

    switch (result.status) {
      case "edited":
        return this.savedResponse(result.formula);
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
    formulaId: string | undefined,
  ): Promise<Response> {
    const coach = args.context
      .get(accessContext)
      .requireAccount({ role: "COACH" });
    const id = idSchema.safeParse(formulaId);

    if (!id.success) {
      return this.notFoundResponse();
    }

    const result = await this.options.deleteOwnFormulaUseCase.execute({
      ownerAccountId: coach.id,
      formulaId: id.data,
    });

    switch (result.status) {
      case "deleted":
        return Response.json(
          ownFormulaDeletedAnswerSchema.parse({ status: "deleted" }),
        );
      case "not-found":
        return this.notFoundResponse();
      case "failed":
        return this.serverErrorResponse();
    }
  }

  private async readDraft(request: Request) {
    return ownFormulaRequestSchema.safeParse(
      await readJsonRequestBody(request, {
        maxBytes: OWN_FORMULA_REQUEST_MAX_BYTES,
      }),
    );
  }

  private unreadableResponse(): Response {
    return createBadRequestResponse("The formula could not be read.");
  }

  private savedResponse(formula: OwnFormula): Response {
    return Response.json(
      ownFormulaSavedAnswerSchema.parse({
        status: "saved",
        formula: presentOwnFormula(formula),
      }),
    );
  }

  private problemsResponse(problems: OwnFormulaDraftProblems): Response {
    return Response.json(ownFormulaProblemsAnswerSchema.parse({ problems }), {
      status: 422,
    });
  }

  private notFoundResponse(): Response {
    return Response.json(
      ownFormulaNotFoundAnswerSchema.parse({ status: "not-found" }),
      { status: 404 },
    );
  }

  private serverErrorResponse(): Response {
    return new Response("Internal Server Error", { status: 500 });
  }
}
