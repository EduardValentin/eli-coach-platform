import type { LoaderFunctionArgs } from "react-router";
import { z } from "zod";

import {
  createPrivateMediaResponse,
  parseByteRange,
} from "~/shared/http/index.server";
import { accessContext } from "~/bounded-contexts/access/public/session";
import type {
  OpenOwnExerciseVideoUseCase,
  ReadOwnProgramUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  OwnProgramState,
  OwnProgramView,
} from "~/bounded-contexts/programs/training-programs/public/own-program";
import { presentProgramPlan } from "~/bounded-contexts/programs/training-programs/public/program-page";

type OwnProgramControllerOptions = {
  readOwnProgramUseCase: ReadOwnProgramUseCase;
  openOwnExerciseVideoUseCase: OpenOwnExerciseVideoUseCase;
};

type ExerciseVideoAddress = { exerciseId?: string; videoId?: string };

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
        level: reading.level,
        language: reading.language,
        libraryExercises: reading.libraryExercises,
      },
      versions: reading.versions.map(({ number, publishedAt }) => ({
        number,
        publishedAt: publishedAt.toISOString(),
      })),
    };
  }

  async loadOwnProgramState(
    args: LoaderFunctionArgs,
  ): Promise<OwnProgramState> {
    const { state } = await this.loadOwnProgram(args);

    return state;
  }

  async openExerciseVideo(
    args: LoaderFunctionArgs,
    address: ExerciseVideoAddress,
  ): Promise<Response> {
    const { session } = args.context.get(accessContext);
    const exerciseId = idSchema.safeParse(address.exerciseId);
    const videoId = idSchema.safeParse(address.videoId);

    if (
      session.kind === "anonymous" ||
      session.account.role !== "CLIENT" ||
      !exerciseId.success ||
      !videoId.success
    ) {
      return this.notFoundResponse();
    }

    const opening = await this.options.openOwnExerciseVideoUseCase.execute({
      authSubjectId: session.account.authSubjectId,
      exerciseId: exerciseId.data,
      videoId: videoId.data,
      requested: parseByteRange(args.request.headers.get("Range")),
    });

    if (opening.status === "not-found") {
      return this.notFoundResponse();
    }

    return createPrivateMediaResponse(opening);
  }

  private notFoundResponse(): Response {
    return new Response("Not Found", { status: 404 });
  }
}
