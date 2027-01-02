import type {
  AnnounceProgramPublicationUseCase,
  ClientCoachingFacts,
  DiscardProgramDraftResult,
  DiscardProgramDraftUseCase,
  ProgramCardReading,
  ProgramDraftReading,
  ProgramIncidentsPort,
  ProgramPublishRefusal,
  PublishProgramResult,
  PublishProgramUseCase,
  ReportProgramPublicationUseCase,
  ReadProgramCardUseCase,
  ReadProgramDocumentUseCase,
  ReadProgramDraftUseCase,
  ReadProgramPageUseCase,
  ReadProgramSetupUseCase,
  SaveProgramDraftResult,
  SaveProgramDraftUseCase,
  SettlePaidCoachingUseCase,
  StartNextVersionResult,
  StartNextVersionUseCase,
  StartProgramResult,
  StartProgramUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  createBadRequestResponse,
  readJsonRequestBody,
} from "~/shared/http/index.server";
import {
  data,
  redirect,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { z } from "zod";

import {
  presentProgramCardDraft,
  presentStillMissing,
  type ProgramCardView,
} from "~/bounded-contexts/programs/training-programs/public/program-card";
import { presentOwnFormula } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import {
  PROGRAM_DRAFT_REFUSALS,
  programDraftRefusalSchema,
  programDraftSavedAnswerSchema,
  programDraftSaveRequestSchema,
  type ProgramDraftClientProfile,
  type ProgramDraftView,
  type PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-draft";
import {
  PROGRAM_DRAFT_DISCARD_ERRORS,
  PROGRAM_PUBLICATION_ERRORS,
  programDraftDiscardedAnswerSchema,
  programDraftDiscardErrorSchema,
  programPublicationErrorSchema,
  programPublicationRefusedAnswerSchema,
  programPublicationRequestSchema,
  programPublishedAnswerSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-publication";
import {
  presentNextVersion,
  presentProgramPlan,
  presentVersionRows,
  type ProgramPageView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";
import {
  versionNumberOf,
  type CoachProgramDocumentView,
} from "~/bounded-contexts/programs/training-programs/public/program-document";
import {
  PROGRAM_VERSION_START_ERRORS,
  programVersionStartedAnswerSchema,
  programVersionStartErrorSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-version-start";
import {
  programSetupChoices,
  programSetupRequestSchema,
  type ProgramCreateOutcome,
  type ProgramSetupView,
} from "~/bounded-contexts/programs/training-programs/public/program-setup";
import type { UnitOfWork } from "~/shared/http/unit-of-work";
import { accessContext } from "~/bounded-contexts/access/public/session";
import {
  programBuilderPath,
  programPagePath,
  programSetupPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { coachClientPath } from "~/bounded-contexts/clients/public/paths";

import { appAddressOf } from "~/shared/http/base-path";
import { programDocumentContentOf } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/program-document-content.server";

type CoachProgramControllerOptions = {
  readProgramCardUseCase: ReadProgramCardUseCase;
  readProgramPageUseCase: ReadProgramPageUseCase;
  readProgramDocumentUseCase: ReadProgramDocumentUseCase;
  readProgramSetupUseCase: ReadProgramSetupUseCase;
  startProgramUseCase: StartProgramUseCase;
  readProgramDraftUseCase: ReadProgramDraftUseCase;
  saveProgramDraftUseCase: SaveProgramDraftUseCase;
  publishProgramUseCase: PublishProgramUseCase;
  reportProgramPublicationUseCase: ReportProgramPublicationUseCase;
  announceProgramPublicationUseCase: AnnounceProgramPublicationUseCase;
  discardProgramDraftUseCase: DiscardProgramDraftUseCase;
  startNextVersionUseCase: StartNextVersionUseCase;
  settlePaidCoachingUseCase: SettlePaidCoachingUseCase;
  unitOfWork: UnitOfWork;
  programIncidentsPort: ProgramIncidentsPort;
  publicAppUrl: string;
  appBasePath: string;
};

type DocumentAddress = { clientId?: string; version?: string };

type DocumentAnswer =
  CoachProgramDocumentView | ReturnType<typeof data<CoachProgramDocumentView>>;

type ProgramReading = Extract<ProgramCardReading, { status: "program" }>;

type DraftPublishedPlan = Extract<
  ProgramDraftReading,
  { status: "draft" }
>["publishedPlan"];

type StartCommand = Parameters<StartProgramUseCase["execute"]>[0];

type DraftRefusal = (typeof PROGRAM_DRAFT_REFUSALS)[number];

const PROGRAM_SETUP_REQUEST_MAX_BYTES = 16 * 1024;

const PROGRAM_DRAFT_REQUEST_MAX_BYTES = 4 * 1024 * 1024;

const PROGRAM_PUBLICATION_REQUEST_MAX_BYTES = 1024;

const FIRST_VERSION_NUMBER = 1;

const DRAFT_REFUSAL_STATUS: Record<DraftRefusal, number> = {
  "changed-elsewhere": 409,
  "not-a-draft": 409,
  "level-and-language-fixed": 409,
  "no-program": 404,
};

const PUBLICATION_ERROR_STATUS: Record<
  (typeof PROGRAM_PUBLICATION_ERRORS)[number],
  number
> = {
  "changed-elsewhere": 409,
  "not-a-draft": 409,
  "no-program": 404,
};

const DISCARD_ERROR_STATUS: Record<
  (typeof PROGRAM_DRAFT_DISCARD_ERRORS)[number],
  number
> = {
  "not-a-draft": 409,
  "no-program": 404,
};

const VERSION_START_ERROR_STATUS: Record<
  (typeof PROGRAM_VERSION_START_ERRORS)[number],
  number
> = {
  "coaching-ended": 409,
  "nothing-published": 409,
  "no-program": 404,
};

const clientIdSchema = z.uuid();

export class CoachProgramController {
  constructor(private readonly options: CoachProgramControllerOptions) {}

  async loadCard(
    args: LoaderFunctionArgs,
    clientId: string | undefined,
  ): Promise<ProgramCardView> {
    const target = this.requireCoachClientId(args, clientId);
    const reading = await this.options.readProgramCardUseCase.execute({
      clientId: target,
    });

    switch (reading.status) {
      case "unknown-client":
        throw this.notFoundResponse();
      case "program":
        return this.draftCard(reading);
      case "published":
        return {
          state: "published",
          gender: reading.gender,
          plan: presentProgramPlan(reading),
          nextVersion: presentNextVersion(reading),
          coachingEnded: reading.coachingEnded,
        };
      case "waiting":
      case "ready-to-build":
      case "coaching-ended":
        return { state: reading.status, gender: reading.gender };
    }
  }

  async loadProgramPage(
    args: LoaderFunctionArgs,
    clientId: string | undefined,
  ): Promise<ProgramPageView> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const reading = await this.options.readProgramPageUseCase.execute({
      clientId: target,
      coachAccountId: coach.id,
    });

    switch (reading.status) {
      case "unknown-client":
        throw this.notFoundResponse();
      case "no-program":
        return {
          state: "no-program",
          client: reading.client,
          standing: reading.standing,
        };
      case "draft":
        return {
          state: "draft",
          client: reading.client,
          coachingEnded: reading.coachingEnded,
          versionNumber: reading.versionNumber,
        };
      case "published":
        return {
          state: "published",
          client: reading.client,
          coachingEnded: reading.coachingEnded,
          plan: presentProgramPlan(reading),
          reading: {
            content: reading.content,
            guideTexts: reading.guideTexts,
            level: reading.level,
            language: reading.language,
            libraryExercises: reading.libraryExercises,
          },
          versions: presentVersionRows(reading.versions),
          nextVersion: presentNextVersion(reading),
          nutrition: reading.nutrition,
        };
    }
  }

  async loadDocument(
    args: LoaderFunctionArgs,
    { clientId, version }: DocumentAddress,
  ): Promise<DocumentAnswer> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const reading = await this.options.readProgramDocumentUseCase.execute({
      clientId: target,
      coachAccountId: coach.id,
      versionNumber: versionNumberOf(version),
    });

    switch (reading.status) {
      case "unknown-client":
        throw this.notFoundResponse();
      case "unavailable":
        return this.missingDocument({
          state: "unavailable",
          client: reading.client,
        });
      case "draft":
        return this.missingDocument({
          state: "draft",
          client: reading.client,
          coachingEnded: reading.coachingEnded,
          versionNumber: reading.versionNumber,
        });
      case "document":
        return {
          state: "document",
          client: reading.client,
          document: programDocumentContentOf(
            reading.client,
            reading.document,
            appAddressOf(this.options),
          ),
        };
    }
  }

  async loadSetup(
    args: LoaderFunctionArgs,
    clientId: string | undefined,
  ): Promise<ProgramSetupView> {
    const target = this.requireCoachClientId(args, clientId);
    const reading = await this.options.readProgramSetupUseCase.execute({
      clientId: target,
    });

    switch (reading.status) {
      case "unknown-client":
        throw this.notFoundResponse();
      case "has-program":
        throw redirect(programBuilderPath(target));
      case "coaching-ended":
        throw redirect(coachClientPath(target));
      case "not-approved":
        return { state: "not-ready", client: reading.client };
      case "ready":
        return {
          state: "ready",
          client: reading.client,
          startingValues: {
            ...reading.startingValues,
            equipment: [...reading.startingValues.equipment],
          },
          choices: programSetupChoices(reading),
        };
    }
  }

  async create(
    args: ActionFunctionArgs,
    clientId: string | undefined,
  ): Promise<ProgramCreateOutcome> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const setup = programSetupRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: PROGRAM_SETUP_REQUEST_MAX_BYTES,
      }),
    );

    if (!setup.success) {
      throw createBadRequestResponse("The program setup could not be read.");
    }

    const result = await this.startInUnitOfWork({
      coachAccountId: coach.id,
      clientId: target,
      setup: setup.data,
    });

    switch (result.status) {
      case "started":
      case "has-program":
        throw redirect(programBuilderPath(target));
      case "coaching-ended":
        throw redirect(coachClientPath(target));
      case "not-approved":
        throw redirect(programSetupPath(target));
      case "unknown-client":
        throw this.notFoundResponse();
      case "invalid":
        return { status: "invalid", problems: result.problems };
      case "failed":
        return { status: "failed" };
    }
  }

  async loadDraft(
    args: LoaderFunctionArgs,
    clientId: string | undefined,
  ): Promise<ProgramDraftView> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const reading = await this.options.readProgramDraftUseCase.execute({
      clientId: target,
      coachAccountId: coach.id,
    });

    switch (reading.status) {
      case "unknown-client":
        throw this.notFoundResponse();
      case "no-draft":
        throw redirect(programPagePath(target));
      case "no-program":
        return { state: "no-program", client: reading.client };
      case "draft": {
        const { client, coachingEnded, level, language, draft, coachingFacts } =
          reading;

        return {
          state: "draft",
          client,
          coachingEnded,
          level,
          language,
          versionNumber: draft.versionNumber,
          content: draft.content,
          guideTexts: draft.guideTexts,
          changeNote: draft.changeNote,
          updatedAt: draft.updatedAt.toISOString(),
          startingBlockSetup: reading.startingBlockSetup,
          libraryExercises: reading.libraryExercises,
          nutritionLibrary: reading.nutritionLibrary,
          clientAllergens: reading.clientAllergens,
          foodAllergens: reading.foodAllergens,
          clientProfile: coachingFacts && this.clientProfileOf(coachingFacts),
          nutritionFacts: reading.nutritionFacts,
          ownFormulas: reading.ownFormulas.map(presentOwnFormula),
          cycle: reading.cycle,
          libraryEquipment: reading.libraryEquipment,
          now: reading.now.toISOString(),
          publishOpensAt: reading.publishOpensAt?.toISOString() ?? null,
          dayOne: reading.dayOne?.toISOString() ?? null,
          publishedPlan: this.publishedPlanViewOf(reading.publishedPlan),
        };
      }
    }
  }

  async saveDraft(
    args: ActionFunctionArgs,
    clientId: string | undefined,
  ): Promise<Response> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const request = programDraftSaveRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: PROGRAM_DRAFT_REQUEST_MAX_BYTES,
      }),
    );

    if (!request.success) {
      this.options.programIncidentsPort.draftSaveRefused({
        clientId: target,
        reason: "unreadable",
      });

      return createBadRequestResponse("The program draft could not be read.");
    }

    const { updatedAt, ...draft } = request.data;
    const result = await this.options.unitOfWork(() =>
      this.options.saveProgramDraftUseCase.execute({
        coachAccountId: coach.id,
        clientId: target,
        ...draft,
        expectedUpdatedAt: new Date(updatedAt),
      }),
    );

    this.recordDraftSave(target, result);

    return this.draftSaveResponse(result);
  }

  async publish(
    args: ActionFunctionArgs,
    clientId: string | undefined,
  ): Promise<Response> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const request = programPublicationRequestSchema.safeParse(
      await readJsonRequestBody(args.request, {
        maxBytes: PROGRAM_PUBLICATION_REQUEST_MAX_BYTES,
      }),
    );

    if (!request.success) {
      return createBadRequestResponse("The publish request could not be read.");
    }

    const result = await this.options.unitOfWork(() =>
      this.options.publishProgramUseCase.execute({
        clientId: target,
        coachAccountId: coach.id,
        expectedUpdatedAt: new Date(request.data.updatedAt),
        timeZone: request.data.timeZone,
      }),
    );

    if (result.status === "published") {
      await this.options.reportProgramPublicationUseCase.execute({
        clientId: target,
        coachAccountId: coach.id,
        versionNumber: result.publication.versionNumber,
        ...result.draft,
      });
    }

    if (this.publishedVersionOne(result)) {
      await this.options.settlePaidCoachingUseCase.execute(target);
    }

    if (result.status === "published") {
      await this.options.announceProgramPublicationUseCase.execute({
        clientId: target,
        ...result.publication,
      });
    }

    return this.publishResponse(result, target);
  }

  async discard(
    args: ActionFunctionArgs,
    clientId: string | undefined,
  ): Promise<Response> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const result = await this.options.unitOfWork(() =>
      this.options.discardProgramDraftUseCase.execute({
        clientId: target,
        coachAccountId: coach.id,
      }),
    );

    return this.discardResponse(result, target);
  }

  async startVersion(
    args: ActionFunctionArgs,
    clientId: string | undefined,
  ): Promise<Response> {
    const coach = args.context.get(accessContext).requirePortalAccess("COACH");
    const target = this.requireClientId(clientId);
    const result = await this.options.unitOfWork(() =>
      this.options.startNextVersionUseCase.execute({
        clientId: target,
        coachAccountId: coach.id,
      }),
    );

    return this.versionStartResponse(result, target);
  }

  private missingDocument(view: CoachProgramDocumentView): DocumentAnswer {
    return data(view, { status: 404 });
  }

  private publishedVersionOne(result: PublishProgramResult): boolean {
    return (
      result.status === "published" &&
      result.publication.versionNumber === FIRST_VERSION_NUMBER
    );
  }

  private publishResponse(
    result: PublishProgramResult,
    clientId: string,
  ): Response {
    switch (result.status) {
      case "published":
        return Response.json(
          programPublishedAnswerSchema.parse({
            status: "published",
            redirectTo: programPagePath(clientId),
          }),
        );
      case "refused":
        return Response.json(
          programPublicationRefusedAnswerSchema.parse({
            error: "refused",
            refusals: result.refusals.map((refusal) =>
              this.wireRefusalOf(refusal),
            ),
            now: result.now.toISOString(),
          }),
          { status: 409 },
        );
      case "invalid-time-zone":
        return createBadRequestResponse("The time zone is not one we know.");
      case "unknown-client":
        return this.notFoundResponse();
      default:
        return Response.json(
          programPublicationErrorSchema.parse({ error: result.status }),
          { status: PUBLICATION_ERROR_STATUS[result.status] },
        );
    }
  }

  private wireRefusalOf(refusal: ProgramPublishRefusal) {
    return refusal.code === "start-date-not-reached"
      ? { ...refusal, opensAt: refusal.opensAt.toISOString() }
      : refusal;
  }

  private discardResponse(
    result: DiscardProgramDraftResult,
    clientId: string,
  ): Response {
    switch (result.status) {
      case "discarded":
        return Response.json(
          programDraftDiscardedAnswerSchema.parse({
            status: "discarded",
            redirectTo:
              result.left === "nothing"
                ? coachClientPath(clientId)
                : programPagePath(clientId),
          }),
        );
      case "unknown-client":
        return this.notFoundResponse();
      default:
        return Response.json(
          programDraftDiscardErrorSchema.parse({ error: result.status }),
          { status: DISCARD_ERROR_STATUS[result.status] },
        );
    }
  }

  private versionStartResponse(
    result: StartNextVersionResult,
    clientId: string,
  ): Response {
    switch (result.status) {
      case "started":
      case "continued":
        return Response.json(
          programVersionStartedAnswerSchema.parse({
            status: "started",
            redirectTo: programBuilderPath(clientId),
          }),
        );
      case "unknown-client":
        return this.notFoundResponse();
      default:
        return Response.json(
          programVersionStartErrorSchema.parse({ error: result.status }),
          { status: VERSION_START_ERROR_STATUS[result.status] },
        );
    }
  }

  private publishedPlanViewOf(
    publishedPlan: DraftPublishedPlan,
  ): PublishedPlanView | null {
    if (!publishedPlan) {
      return null;
    }

    const { plan, blocks } = publishedPlan;

    return {
      versionNumber: plan.versionNumber,
      publishedAt: plan.publishedAt.toISOString(),
      dayOne: plan.dayOne.toISOString(),
      blocks,
    };
  }

  private clientProfileOf({
    goal,
    equipment,
    trainingPlace,
    trainingDays,
    sessionMinutes,
    limitations,
  }: ClientCoachingFacts): ProgramDraftClientProfile {
    return {
      goal,
      equipment,
      trainingPlace,
      trainingDays,
      sessionMinutes,
      limitations,
    };
  }

  private recordDraftSave(
    clientId: string,
    result: SaveProgramDraftResult,
  ): void {
    const { programIncidentsPort } = this.options;

    if (result.status === "saved") {
      programIncidentsPort.draftSaved({
        clientId,
        versionNumber: result.versionNumber,
      });
    } else {
      programIncidentsPort.draftSaveRefused({
        clientId,
        reason: result.status,
      });
    }
  }

  private draftSaveResponse(result: SaveProgramDraftResult): Response {
    switch (result.status) {
      case "saved":
        return Response.json(
          programDraftSavedAnswerSchema.parse({
            status: "saved",
            updatedAt: result.updatedAt.toISOString(),
          }),
        );
      case "not-well-formed":
        return createBadRequestResponse(
          "The program draft is not well formed.",
        );
      case "unknown-client":
        return this.notFoundResponse();
      default:
        return Response.json(
          programDraftRefusalSchema.parse({ error: result.status }),
          { status: DRAFT_REFUSAL_STATUS[result.status] },
        );
    }
  }

  private async startInUnitOfWork(
    command: StartCommand,
  ): Promise<StartProgramResult | { status: "failed" }> {
    try {
      return await this.options.unitOfWork(() =>
        this.options.startProgramUseCase.execute(command),
      );
    } catch (error) {
      this.options.programIncidentsPort.programStartFailed({
        clientId: command.clientId,
        error,
      });

      return { status: "failed" };
    }
  }

  private draftCard({
    gender,
    coachingEnded,
    draft,
  }: ProgramReading): ProgramCardView {
    if (coachingEnded) {
      return {
        state: "draft-coaching-ended",
        gender,
        draft: presentProgramCardDraft(draft),
      };
    }

    return {
      state: "draft",
      gender,
      draft: presentProgramCardDraft(draft),
      stillMissing: presentStillMissing(draft),
    };
  }

  private requireCoachClientId(
    args: LoaderFunctionArgs,
    clientId: string | undefined,
  ): string {
    args.context.get(accessContext).requirePortalAccess("COACH");

    return this.requireClientId(clientId);
  }

  private requireClientId(clientId: string | undefined): string {
    const target = clientIdSchema.safeParse(clientId);

    if (!target.success) {
      throw this.notFoundResponse();
    }

    return target.data;
  }

  private notFoundResponse(): Response {
    return new Response("Not Found", { status: 404 });
  }
}
