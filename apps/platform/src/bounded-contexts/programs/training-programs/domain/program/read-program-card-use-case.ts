import type { ClockPort } from "../clock-port";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type { ClientCoachingPort } from "./client-coaching-port";
import type { ClientGender, ClientIdentityPort } from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import { Program, type PublishedPlan } from "./program";
import type { ProgramStorePort } from "./program-store-port";
import type { DraftSummary } from "./program-version";
import type { Weekday } from "./vocabulary";

type ReadProgramCardCommand = { clientId: string };

export type ProgramCardReading =
  | { status: "unknown-client" }
  | {
      status: "waiting" | "ready-to-build" | "coaching-ended";
      gender: ClientGender;
    }
  | {
      status: "program";
      gender: ClientGender;
      coachingEnded: boolean;
      draft: DraftSummary;
    }
  | {
      status: "published";
      gender: ClientGender;
      plan: PublishedPlan;
      checkInWeekday: Weekday | null;
      now: Date;
      coachingEnded: boolean;
      draftVersionNumber: number | null;
    };

type ReadProgramCardUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  clientCoachingPort: Pick<ClientCoachingPort, "find">;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  checkInWeekdayPort: CheckInWeekdayPort;
  clockPort: ClockPort;
};

export class ReadProgramCardUseCase {
  constructor(private readonly options: ReadProgramCardUseCaseOptions) {}

  async execute({
    clientId,
  }: ReadProgramCardCommand): Promise<ProgramCardReading> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      clientCoachingPort,
      programStorePort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const coachingEnded = await coachingEndedPort.hasEnded(clientId);
    const clientCoaching = await clientCoachingPort.find(clientId);
    const program = await programStorePort.findByClientId(clientId);
    const eligibility = Program.eligibilityFor({
      client,
      coachingEnded,
      clientCoaching,
      program,
    });

    const { gender } = eligibility.client;

    switch (eligibility.status) {
      case "has-program":
        return this.programReading(eligibility.program, {
          clientId,
          gender,
          coachingEnded: eligibility.coachingEnded,
        });
      case "coaching-ended":
        return { status: "coaching-ended", gender };
      case "not-approved":
        return { status: "waiting", gender };
      case "eligible":
        return { status: "ready-to-build", gender };
    }
  }

  private async programReading(
    program: Program,
    her: { clientId: string; gender: ClientGender; coachingEnded: boolean },
  ): Promise<ProgramCardReading> {
    const plan = program.publishedPlan();

    if (plan) {
      return {
        status: "published",
        gender: her.gender,
        plan,
        checkInWeekday:
          await this.options.checkInWeekdayPort.preferredWeekdayOf(
            her.clientId,
          ),
        now: this.options.clockPort.now(),
        coachingEnded: her.coachingEnded,
        draftVersionNumber: program.draft()?.versionNumber ?? null,
      };
    }

    const draft = program.draftSummary();

    if (!draft) {
      throw new Error("A program holds a draft or a published version.");
    }

    return {
      status: "program",
      gender: her.gender,
      coachingEnded: her.coachingEnded,
      draft,
    };
  }
}
