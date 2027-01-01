import type { ClockPort } from "../clock-port";
import type { CalendarDay } from "./calendar-day";
import type { ClientCyclePort } from "./client-cycle-port";
import type { ClientIdentityPort } from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { PaidCoachingPort } from "./paid-coaching-port";
import type { Program, PublishedPlan } from "./program";
import type { ProgramContent } from "./program-content";
import type { ProgramStorePort } from "./program-store-port";
import type { ProgramWorkStartPort } from "./program-work-start-port";
import { PublishRefusals, type PublishRefusal } from "./publish-refusals";
import type { ClientLevel } from "./vocabulary";
import type { ZonedDaysPort } from "./zoned-days-port";

type PublishProgramCommand = {
  clientId: string;
  coachAccountId: string;
  expectedUpdatedAt: Date;
  timeZone: string;
};

export type ProgramPublishRefusal =
  | PublishRefusal
  | { code: "start-date-not-reached"; opensAt: Date }
  | { code: "coaching-ended" };

type ProgramPublication = {
  programId: string;
  versionNumber: number;
  publishedAt: Date;
};

type PublishedDraft = { level: ClientLevel; content: ProgramContent };

export type PublishProgramResult =
  | {
      status: "published";
      publication: ProgramPublication;
      draft: PublishedDraft;
    }
  | { status: "refused"; refusals: ProgramPublishRefusal[]; now: Date }
  | {
      status:
        | "unknown-client"
        | "no-program"
        | "not-a-draft"
        | "invalid-time-zone"
        | "changed-elsewhere";
    };

type PublishProgramUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  clientCyclePort: ClientCyclePort;
  programStorePort: Pick<ProgramStorePort, "findByClientId" | "publishDraft">;
  programWorkStartPort: ProgramWorkStartPort;
  coachingEndedPort: CoachingEndedPort;
  paidCoachingPort: Pick<PaidCoachingPort, "startPaidPeriod">;
  zonedDaysPort: ZonedDaysPort;
  clockPort: ClockPort;
};

type ClientDay = { clientId: string; today: CalendarDay; timeZone: string };

export class PublishProgramUseCase {
  constructor(private readonly options: PublishProgramUseCaseOptions) {}

  async execute({
    clientId,
    expectedUpdatedAt,
    timeZone,
  }: PublishProgramCommand): Promise<PublishProgramResult> {
    const {
      clientIdentityPort,
      clientCyclePort,
      programStorePort,
      zonedDaysPort,
      clockPort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program) {
      return { status: "no-program" };
    }

    const draft = program.draft();

    if (!draft) {
      return { status: "not-a-draft" };
    }

    const now = clockPort.now();
    const today = zonedDaysPort.dayOf(now, timeZone);

    if (!today) {
      return { status: "invalid-time-zone" };
    }
    if (draft.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
      return { status: "changed-elsewhere" };
    }

    const publishedDayOne = program.publishedPlan()?.dayOne;
    const dayOneInZone = publishedDayOne
      ? zonedDaysPort.dayOf(publishedDayOne, timeZone)
      : null;
    const cycleFacts = await clientCyclePort.factsOf(clientId);
    const publishing = program.publish(
      now,
      { today, dayOne: dayOneInZone },
      { ...cycleFacts, gender: client.gender },
    );

    if (publishing.status === "not-a-draft") {
      return publishing;
    }

    const refusals: ProgramPublishRefusal[] = [
      ...(publishing.status === "refused" ? publishing.refusals : []),
      ...(await this.clientRefusals({ clientId, today, timeZone })),
    ];

    if (publishing.status === "refused" || refusals.length > 0) {
      return { status: "refused", refusals, now };
    }

    const outcome = await programStorePort.publishDraft({
      program: publishing.program,
      expectedUpdatedAt,
    });

    if (outcome !== "published") {
      return { status: outcome };
    }

    const { dayOne } = this.publishedPlanOf(publishing.program);
    await this.options.paidCoachingPort.startPaidPeriod({ clientId, dayOne });

    return {
      status: "published",
      publication: {
        programId: program.id,
        versionNumber: draft.versionNumber,
        publishedAt: now,
      },
      draft: { level: program.level, content: draft.content },
    };
  }

  private publishedPlanOf(program: Program): PublishedPlan {
    const plan = program.publishedPlan();

    if (!plan) {
      throw new Error(`Program ${program.id} was published without a plan.`);
    }

    return plan;
  }

  private async clientRefusals(
    clientDay: ClientDay,
  ): Promise<ProgramPublishRefusal[]> {
    const startDate = await this.startDateRefusal(clientDay);
    const coachingEnded = await this.options.coachingEndedPort.hasEnded(
      clientDay.clientId,
    );

    return [
      ...(startDate ? [startDate] : []),
      ...(coachingEnded ? [{ code: "coaching-ended" as const }] : []),
    ];
  }

  private async startDateRefusal({
    clientId,
    today,
    timeZone,
  }: ClientDay): Promise<ProgramPublishRefusal | null> {
    const { programWorkStartPort, zonedDaysPort } = this.options;
    const workStart = await programWorkStartPort.workStartOf(clientId);

    if (!workStart) {
      return null;
    }

    const refusal = PublishRefusals.startDateOf(
      today,
      zonedDaysPort.dayOf(workStart, timeZone),
    );

    return refusal && { ...refusal, opensAt: workStart };
  }
}
