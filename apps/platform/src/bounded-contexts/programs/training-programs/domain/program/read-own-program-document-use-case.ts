import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { OwnClientPort } from "./own-client-port";
import type { Program, VersionReading } from "./program";
import { ProgramExerciseIds } from "./program-exercise-ids";
import type { ProgramStorePort } from "./program-store-port";
import type { VersionDocument } from "./version-document";

export type RequestedVersion =
  | { kind: "published" }
  | { kind: "numbered"; versionNumber: number }
  | { kind: "malformed" };

type ReadOwnProgramDocumentCommand = {
  authSubjectId: string;
  requested: RequestedVersion;
};

export type OwnProgramDocumentReading =
  | { status: "awaiting" }
  | { status: "unavailable" }
  | { status: "document"; client: ClientIdentity; document: VersionDocument };

type ReadOwnProgramDocumentUseCaseOptions = {
  ownClientPort: OwnClientPort;
  clientIdentityPort: ClientIdentityPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  checkInWeekdayPort: CheckInWeekdayPort;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listUsedByProgram">;
  clockPort: ClockPort;
};

type RequestedReading =
  | { status: "awaiting" | "unavailable" }
  | { status: "readable"; reading: VersionReading };

export class ReadOwnProgramDocumentUseCase {
  constructor(private readonly options: ReadOwnProgramDocumentUseCaseOptions) {}

  async execute({
    authSubjectId,
    requested,
  }: ReadOwnProgramDocumentCommand): Promise<OwnProgramDocumentReading> {
    const {
      ownClientPort,
      clientIdentityPort,
      programStorePort,
      checkInWeekdayPort,
      libraryExercisesPort,
      clockPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const client = clientId ? await clientIdentityPort.find(clientId) : null;

    if (!client) {
      return { status: "awaiting" };
    }

    const program = await programStorePort.findByClientId(client.clientId);

    if (!program) {
      return { status: "awaiting" };
    }

    const requestedReading = ReadOwnProgramDocumentUseCase.readingOf(
      program,
      requested,
    );

    if (requestedReading.status !== "readable") {
      return { status: requestedReading.status };
    }

    const { plan, content } = requestedReading.reading;
    const exercises = await libraryExercisesPort.listUsedByProgram(
      ProgramExerciseIds.usedBy(content),
    );

    return {
      status: "document",
      client,
      document: {
        plan,
        content,
        level: program.level,
        language: program.language,
        libraryExercises: exercises.map((exercise) => ({
          ...exercise,
          archived: false,
        })),
        checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(
          client.clientId,
        ),
        now: clockPort.now(),
      },
    };
  }

  private static readingOf(
    program: Program,
    requested: RequestedVersion,
  ): RequestedReading {
    if (requested.kind === "malformed") {
      return { status: "unavailable" };
    }

    const reading =
      requested.kind === "published"
        ? program.publishedReading()
        : program.versionReading(requested.versionNumber);

    if (reading) {
      return { status: "readable", reading };
    }

    return {
      status: requested.kind === "published" ? "awaiting" : "unavailable",
    };
  }
}
