import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { PublishedPlan } from "./program";
import type { ProgramStorePort } from "./program-store-port";
import type { Weekday } from "./vocabulary";

type ReadProgramPageCommand = { clientId: string };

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
      plan: PublishedPlan;
      checkInWeekday: Weekday | null;
      now: Date;
    };

type ReadProgramPageUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  checkInWeekdayPort: CheckInWeekdayPort;
  clockPort: ClockPort;
};

export class ReadProgramPageUseCase {
  constructor(private readonly options: ReadProgramPageUseCaseOptions) {}

  async execute({
    clientId,
  }: ReadProgramPageCommand): Promise<ProgramPageReading> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      programStorePort,
      checkInWeekdayPort,
      clockPort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);
    const plan = program?.publishedPlan();

    if (plan) {
      return {
        status: "published",
        client,
        plan,
        checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(clientId),
        now: clockPort.now(),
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
