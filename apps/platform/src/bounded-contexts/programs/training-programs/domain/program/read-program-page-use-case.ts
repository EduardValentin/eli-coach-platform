import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { PublishedPlan, VersionListing } from "./program";
import type { ProgramContent } from "./program-content";
import type { GuideTexts } from "./program-texts";
import type { ProgramStorePort } from "./program-store-port";
import type { ClientLevel, ProgramLanguage, Weekday } from "./vocabulary";

type ReadProgramPageCommand = { clientId: string; coachAccountId: string };

export type ProgramPageReading =
  | { status: "unknown-client" | "no-program" }
  | {
      status: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | {
      status: "published";
      client: ClientIdentity;
      coachingEnded: boolean;
      plan: PublishedPlan;
      content: ProgramContent;
      guideTexts: GuideTexts;
      level: ClientLevel;
      language: ProgramLanguage;
      libraryExercises: LibraryExercise[];
      checkInWeekday: Weekday | null;
      now: Date;
      versions: VersionListing[];
      draftVersionNumber: number | null;
    };

type ReadProgramPageUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  checkInWeekdayPort: CheckInWeekdayPort;
  libraryExercisesPort: LibraryExercisesPort;
  clockPort: ClockPort;
};

export class ReadProgramPageUseCase {
  constructor(private readonly options: ReadProgramPageUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
  }: ReadProgramPageCommand): Promise<ProgramPageReading> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      programStorePort,
      checkInWeekdayPort,
      libraryExercisesPort,
      clockPort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);
    const reading = program?.publishedReading();

    if (program && reading) {
      return {
        status: "published",
        client,
        coachingEnded: await coachingEndedPort.hasEnded(clientId),
        plan: reading.plan,
        content: reading.content,
        guideTexts: reading.guideTexts,
        level: program.level,
        language: program.language,
        libraryExercises: await libraryExercisesPort.listFor(coachAccountId),
        checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(clientId),
        now: clockPort.now(),
        versions: program.versionListing(),
        draftVersionNumber: program.draft()?.versionNumber ?? null,
      };
    }

    const draft = program?.draft();

    if (!draft) {
      return { status: "no-program" };
    }

    return {
      status: "draft",
      client,
      coachingEnded: await coachingEndedPort.hasEnded(clientId),
      versionNumber: draft.versionNumber,
    };
  }
}
