import type { ClockPort } from "../clock-port";
import type { LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { OwnClientPort } from "./own-client-port";
import type { Program, PublishedPlan, WhatChanged } from "./program";
import { contentForClient, type ProgramContent } from "./program-content";
import type { GuideTexts } from "./program-texts";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipeSwap } from "./recipe-swap";
import type { VersionNutrition } from "./version-nutrition";
import type { ClientLevel, ProgramLanguage } from "./vocabulary";
import type { WhatChangedDismissalsPort } from "./what-changed-dismissals-port";

type ReadOwnProgramCommand = { authSubjectId: string };

export type OwnProgramReading =
  | { status: "awaiting" }
  | {
      status: "published";
      plan: PublishedPlan;
      content: ProgramContent;
      guideTexts: GuideTexts;
      level: ClientLevel;
      language: ProgramLanguage;
      libraryExercises: LibraryExercise[];
      now: Date;
      versions: { number: number; publishedAt: Date; changeNote: string }[];
      whatChanged: WhatChanged | null;
      nutrition: {
        versionNumber: number;
        nutrition: VersionNutrition;
        swaps: RecipeSwap[];
      }[];
    };

type ReadOwnProgramUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listUsedByProgram">;
  whatChangedDismissalsPort: Pick<WhatChangedDismissalsPort, "isDismissed">;
  clockPort: ClockPort;
};

export class ReadOwnProgramUseCase {
  constructor(private readonly options: ReadOwnProgramUseCaseOptions) {}

  async execute({
    authSubjectId,
  }: ReadOwnProgramCommand): Promise<OwnProgramReading> {
    const {
      ownClientPort,
      programStorePort,
      libraryExercisesPort,
      whatChangedDismissalsPort,
      clockPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);

    if (!clientId) {
      return { status: "awaiting" };
    }

    const program = await programStorePort.findByClientId(clientId);
    const reading = program?.publishedReading();

    if (!program || !reading) {
      return { status: "awaiting" };
    }

    const exercises = await libraryExercisesPort.listUsedByProgram(
      ProgramExerciseIds.usedBy(reading.content),
    );

    return {
      status: "published",
      plan: reading.plan,
      content: contentForClient(reading.content),
      guideTexts: reading.guideTexts,
      level: program.level,
      language: program.language,
      libraryExercises: exercises.map((exercise) => ({
        ...exercise,
        archived: false,
      })),
      now: clockPort.now(),
      versions: program
        .versionListing()
        .flatMap(({ number, publishedAt, changeNote }) =>
          publishedAt ? [{ number, publishedAt, changeNote }] : [],
        ),
      whatChanged: await this.undismissedWhatChanged(program),
      nutrition: program
        .nutritionByVersion()
        .map((version) => ({ ...version, swaps: [] })),
    };
  }

  private async undismissedWhatChanged(
    program: Program,
  ): Promise<WhatChanged | null> {
    const whatChanged = program.whatChanged();

    if (!whatChanged) {
      return null;
    }

    const dismissed = await this.options.whatChangedDismissalsPort.isDismissed({
      programId: program.id,
      versionNumber: whatChanged.versionNumber,
    });

    return dismissed ? null : whatChanged;
  }
}
