import type { ClockPort } from "../clock-port";
import type { CalendarDay } from "./calendar-day";
import type { CheckInWeekdayPort } from "./check-in-weekday-port";
import type { ClientIdentityPort } from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { PaidCoachingPort } from "./paid-coaching-port";
import type { PlaceRefusal } from "./plan-under-way";
import type { Program, PublishedPlan } from "./program";
import type { ProgramStorePort } from "./program-store-port";
import type { ProgramWorkStartPort } from "./program-work-start-port";
import { PublishRefusals, type PublishRefusal } from "./publish-refusals";
import type { ZonedDaysPort } from "./zoned-days-port";

type PublishProgramCommand = {
  clientId: string;
  coachAccountId: string;
  expectedUpdatedAt: Date;
  timeZone: string;
};

export type ProgramPublishRefusal =
  | PublishRefusal
  | PlaceRefusal
  | { code: "start-date-not-reached"; opensAt: Date }
  | { code: "coaching-ended" };

type ProgramPublication = {
  programId: string;
  versionNumber: number;
  publishedAt: Date;
};

export type PublishProgramResult =
  | { status: "published"; publication: ProgramPublication }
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
  programStorePort: Pick<ProgramStorePort, "findByClientId" | "publishDraft">;
  programWorkStartPort: ProgramWorkStartPort;
  coachingEndedPort: CoachingEndedPort;
  paidCoachingPort: Pick<PaidCoachingPort, "startPaidPeriod">;
  checkInWeekdayPort: CheckInWeekdayPort;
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
      programStorePort,
      checkInWeekdayPort,
      zonedDaysPort,
      clockPort,
    } = this.options;

    if (!(await clientIdentityPort.find(clientId))) {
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
    const publishing = program.publish(now, {
      today,
      dayOne: publishedDayOne
        ? zonedDaysPort.dayOf(publishedDayOne, timeZone)
        : null,
      checkInWeekday: await checkInWeekdayPort.preferredWeekdayOf(clientId),
    });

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
