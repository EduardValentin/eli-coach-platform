import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { LibraryExercisesPort } from "./library-exercises-port";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramStorePort } from "./program-store-port";
import type { VersionDocument } from "./version-document";

type ReadProgramDocumentCommand = {
  clientId: string;
  coachAccountId: string;
  versionNumber: number | null;
};

export type ProgramDocumentReading =
  | { status: "unknown-client" }
  | { status: "unavailable"; client: ClientIdentity }
  | {
      status: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | { status: "document"; client: ClientIdentity; document: VersionDocument };

type ReadProgramDocumentUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  checkInWeekdayPort: CheckInWeekdayPort;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listFor">;
  clockPort: ClockPort;
};

export class ReadProgramDocumentUseCase {
  constructor(private readonly options: ReadProgramDocumentUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
    versionNumber,
  }: ReadProgramDocumentCommand): Promise<ProgramDocumentReading> {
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

    if (!program || versionNumber === null) {
      return { status: "unavailable", client };
    }

    if (program.draft()?.versionNumber === versionNumber) {
      return {
        status: "draft",
        client,
        coachingEnded: await coachingEndedPort.hasEnded(clientId),
        versionNumber,
      };
    }

    const reading = program.versionReading(versionNumber);

    if (!reading) {
      return { status: "unavailable", client };
    }

    const usedIds = new Set(ProgramExerciseIds.usedBy(reading.content));
    const library = await libraryExercisesPort.listFor(coachAccountId);

    return {
      status: "document",
      client,
      document: {
        plan: reading.plan,
        content: reading.content,
        level: program.level,
        language: program.language,
        libraryExercises: library.filter(({ id }) => usedIds.has(id)),
        checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(clientId),
        now: clockPort.now(),
      },
    };
  }
}
