import {
  data,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { z } from "zod";

import {
  createPrivateMediaResponse,
  parseByteRange,
} from "~/shared/http/index.server";
import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  DismissWhatChangedUseCase,
  OpenOwnExerciseVideoUseCase,
  OpenOwnRecipePhotoUseCase,
  OwnRecipeReading,
  ReadOwnExerciseUseCase,
  ReadOwnProgramDocumentUseCase,
  ReadOwnProgramUseCase,
  ReadOwnRecipeUseCase,
  RequestedVersion,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  OwnProgramState,
  OwnProgramView,
} from "~/bounded-contexts/programs/training-programs/public/own-program";
import type {
  OwnRecipe,
  OwnRecipeView,
} from "~/bounded-contexts/programs/training-programs/public/own-recipe";
import {
  OWN_RECIPE_QUERY,
  ownRecipePhotoPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import { presentProgramPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";
import {
  versionNumberOf,
  type OwnExerciseView,
  type OwnProgramDocumentView,
} from "~/bounded-contexts/programs/training-programs/public/program-document";

import { appAddressOf } from "~/shared/http/base-path";
import { programDocumentContentOf } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/program-document-content.server";

type OwnProgramControllerOptions = {
  readOwnProgramUseCase: ReadOwnProgramUseCase;
  openOwnExerciseVideoUseCase: OpenOwnExerciseVideoUseCase;
  dismissWhatChangedUseCase: DismissWhatChangedUseCase;
  readOwnProgramDocumentUseCase: ReadOwnProgramDocumentUseCase;
  readOwnExerciseUseCase: ReadOwnExerciseUseCase;
  readOwnRecipeUseCase: ReadOwnRecipeUseCase;
  openOwnRecipePhotoUseCase: OpenOwnRecipePhotoUseCase;
  publicAppUrl: string;
  appBasePath: string;
};

type OwnDocumentAnswer =
  OwnProgramDocumentView | ReturnType<typeof data<OwnProgramDocumentView>>;

type OwnExerciseAnswer =
  OwnExerciseView | ReturnType<typeof data<OwnExerciseView>>;

type OwnRecipeAnswer = OwnRecipeView | ReturnType<typeof data<OwnRecipeView>>;

type ExerciseVideoAddress = { exerciseId?: string; videoId?: string };

type RecipePhotoAddress = { recipeId?: string; photoId?: string };

type FoundRecipe = Extract<OwnRecipeReading, { status: "recipe" }>;

const idSchema = z.uuid();

export class OwnProgramController {
  constructor(private readonly options: OwnProgramControllerOptions) {}

  async loadOwnProgram(args: LoaderFunctionArgs): Promise<OwnProgramView> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const reading = await this.options.readOwnProgramUseCase.execute({
      authSubjectId: client.authSubjectId,
    });

    if (reading.status === "awaiting") {
      return { state: "awaiting" };
    }

    return {
      state: "published",
      plan: presentProgramPlan(reading),
      reading: {
        content: reading.content,
        guideTexts: reading.guideTexts,
        level: reading.level,
        language: reading.language,
        libraryExercises: reading.libraryExercises,
      },
      versions: reading.versions.map(({ number, publishedAt, changeNote }) => ({
        number,
        publishedAt: publishedAt.toISOString(),
        changeNote,
      })),
      whatChanged: reading.whatChanged,
      nutrition: reading.nutrition,
    };
  }

  async loadOwnProgramState(
    args: LoaderFunctionArgs,
  ): Promise<OwnProgramState> {
    const { state } = await this.loadOwnProgram(args);

    return state;
  }

  async loadOwnDocument(
    args: LoaderFunctionArgs,
    version: string | undefined,
  ): Promise<OwnDocumentAnswer> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const reading = await this.options.readOwnProgramDocumentUseCase.execute({
      authSubjectId: client.authSubjectId,
      requested: this.requestedVersionOf(version),
    });

    switch (reading.status) {
      case "awaiting":
        return { state: "awaiting" };
      case "unavailable":
        return data({ state: "unavailable" }, { status: 404 });
      case "document":
        return {
          state: "document",
          document: programDocumentContentOf(
            reading.client,
            reading.document,
            appAddressOf(this.options),
          ),
        };
    }
  }

  async loadOwnExercise(
    args: LoaderFunctionArgs,
    exerciseId: string | undefined,
  ): Promise<OwnExerciseAnswer> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const id = idSchema.safeParse(exerciseId);
    const reading = id.success
      ? await this.options.readOwnExerciseUseCase.execute({
          authSubjectId: client.authSubjectId,
          exerciseId: id.data,
        })
      : null;

    if (reading?.status !== "exercise") {
      return data({ state: "not-found" }, { status: 404 });
    }

    return {
      state: "exercise",
      exercise: reading.exercise,
      cues: reading.cues,
      swaps: reading.swaps,
    };
  }

  async loadOwnRecipe(
    args: LoaderFunctionArgs,
    placedRecipeId: string | undefined,
  ): Promise<OwnRecipeAnswer> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const id = idSchema.safeParse(placedRecipeId);
    const version = new URL(args.request.url).searchParams.get(
      OWN_RECIPE_QUERY.version,
    );
    const versionNumber = version === null ? null : versionNumberOf(version);
    const versionIsMalformed = version !== null && versionNumber === null;
    const reading =
      id.success && !versionIsMalformed
        ? await this.options.readOwnRecipeUseCase.execute({
            authSubjectId: client.authSubjectId,
            placedRecipeId: id.data,
            versionNumber,
          })
        : null;

    if (reading?.status !== "recipe") {
      return data({ state: "not-found" }, { status: 404 });
    }

    return { state: "recipe", recipe: this.ownRecipeOf(reading) };
  }

  async dismissWhatChanged(
    args: ActionFunctionArgs,
    version: string | undefined,
  ): Promise<Response> {
    const client = args.context
      .get(accessContext)
      .requirePortalAccess("CLIENT");
    const versionNumber = versionNumberOf(version);
    const result =
      versionNumber === null
        ? "unknown-version"
        : await this.options.dismissWhatChangedUseCase.execute({
            authSubjectId: client.authSubjectId,
            versionNumber,
          });

    return result === "dismissed"
      ? Response.json({ status: "dismissed" })
      : Response.json({ error: "unknown_version" }, { status: 404 });
  }

  async openExerciseVideo(
    args: LoaderFunctionArgs,
    address: ExerciseVideoAddress,
  ): Promise<Response> {
    const authSubjectId = this.clientSubjectIn(args);
    const exerciseId = idSchema.safeParse(address.exerciseId);
    const videoId = idSchema.safeParse(address.videoId);

    if (!authSubjectId || !exerciseId.success || !videoId.success) {
      return this.notFoundResponse();
    }

    const opening = await this.options.openOwnExerciseVideoUseCase.execute({
      authSubjectId,
      exerciseId: exerciseId.data,
      videoId: videoId.data,
      requested: parseByteRange(args.request.headers.get("Range")),
    });

    if (opening.status === "not-found") {
      return this.notFoundResponse();
    }

    return createPrivateMediaResponse(opening);
  }

  async openRecipePhoto(
    args: LoaderFunctionArgs,
    address: RecipePhotoAddress,
  ): Promise<Response> {
    const authSubjectId = this.clientSubjectIn(args);
    const recipeId = idSchema.safeParse(address.recipeId);
    const photoId = idSchema.safeParse(address.photoId);

    if (!authSubjectId || !recipeId.success || !photoId.success) {
      return this.notFoundResponse();
    }

    const opening = await this.options.openOwnRecipePhotoUseCase.execute({
      authSubjectId,
      recipeId: recipeId.data,
      photoId: photoId.data,
    });

    if (opening.status === "not-found") {
      return this.notFoundResponse();
    }

    return createPrivateMediaResponse({ ...opening, served: "whole" });
  }

  private clientSubjectIn(args: LoaderFunctionArgs): string | null {
    const { session } = args.context.get(accessContext);

    return session.kind === "authenticated" && session.account.role === "CLIENT"
      ? session.account.authSubjectId
      : null;
  }

  private ownRecipeOf({ recipe, photoId }: FoundRecipe): OwnRecipe {
    const {
      placedRecipeId: _placedRecipeId,
      libraryRecipeId,
      ...shown
    } = recipe;

    return {
      ...shown,
      photoPath:
        photoId === null ? null : ownRecipePhotoPath(libraryRecipeId, photoId),
    };
  }

  private requestedVersionOf(version: string | undefined): RequestedVersion {
    if (version === undefined) return { kind: "published" };

    const versionNumber = versionNumberOf(version);

    return versionNumber === null
      ? { kind: "malformed" }
      : { kind: "numbered", versionNumber };
  }

  private notFoundResponse(): Response {
    return new Response("Not Found", { status: 404 });
  }
}
