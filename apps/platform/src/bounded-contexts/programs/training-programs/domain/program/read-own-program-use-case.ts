import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type { LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { OwnClientPort } from "./own-client-port";
import type { Program, PublishedPlan, WhatChanged } from "./program";
import type { ProgramContent } from "./program-content";
import type { GuideTexts } from "./program-texts";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramStorePort } from "./program-store-port";
import type { ClientLevel, ProgramLanguage, Weekday } from "./vocabulary";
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
      checkInWeekday: Weekday | null;
      now: Date;
      versions: { number: number; publishedAt: Date; changeNote: string }[];
      whatChanged: WhatChanged | null;
    };

type ReadOwnProgramUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listUsedByProgram">;
  checkInWeekdayPort: CheckInWeekdayPort;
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
      checkInWeekdayPort,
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
      content: reading.content,
      guideTexts: reading.guideTexts,
      level: program.level,
      language: program.language,
      libraryExercises: exercises.map((exercise) => ({
        ...exercise,
        archived: false,
      })),
      checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(clientId),
      now: clockPort.now(),
      versions: program
        .versionListing()
        .flatMap(({ number, publishedAt, changeNote }) =>
          publishedAt ? [{ number, publishedAt, changeNote }] : [],
        ),
      whatChanged: await this.undismissedWhatChanged(program),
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
