import type { ClockPort } from "../clock-port";
import type { CalendarDay } from "./calendar-day";
import type { ClientAllergensPort } from "./client-allergens-port";
import type { ClientCyclePort } from "./client-cycle-port";
import type { ClientIdentityPort } from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { FoodAllergensPort } from "./food-allergens-port";
import type { LibraryExercisesPort } from "./library-exercises-port";
import { NutritionWarnings, type NutritionWarning } from "./nutrition-warnings";
import type { PaidCoachingPort } from "./paid-coaching-port";
import { PlacedNutritionIds } from "./placed-nutrition-ids";
import type { Program, PublishedPlan } from "./program";
import type { ProgramContent } from "./program-content";
import type { ProgramIncidentsPort } from "./program-incidents-port";
import type { ProgramStorePort } from "./program-store-port";
import type { ProgramWorkStartPort } from "./program-work-start-port";
import { PublishRefusals, type PublishRefusal } from "./publish-refusals";
import { PublishWarnings, type PublishWarning } from "./publish-warnings";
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
  clientCyclePort: ClientCyclePort;
  programStorePort: Pick<ProgramStorePort, "findByClientId" | "publishDraft">;
  programWorkStartPort: ProgramWorkStartPort;
  coachingEndedPort: CoachingEndedPort;
  paidCoachingPort: Pick<PaidCoachingPort, "startPaidPeriod">;
  zonedDaysPort: ZonedDaysPort;
  clockPort: ClockPort;
  clientAllergensPort: ClientAllergensPort;
  foodAllergensPort: FoodAllergensPort;
  libraryExercisesPort: Pick<LibraryExercisesPort, "listFor">;
  programIncidentsPort: Pick<
    ProgramIncidentsPort,
    "programPublished" | "publicationWarningsNotCounted"
  >;
};

type PublishedContent = {
  clientId: string;
  coachAccountId: string;
  level: ClientLevel;
  versionNumber: number;
  content: ProgramContent;
};

type ClientDay = { clientId: string; today: CalendarDay; timeZone: string };

export class PublishProgramUseCase {
  constructor(private readonly options: PublishProgramUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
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
    await this.reportPublication({
      clientId,
      coachAccountId,
      level: program.level,
      versionNumber: draft.versionNumber,
      content: draft.content,
    });

    return {
      status: "published",
      publication: {
        programId: program.id,
        versionNumber: draft.versionNumber,
        publishedAt: now,
      },
    };
  }

  /** The publication stands whether or not its warnings could be read. */
  private async reportPublication(published: PublishedContent): Promise<void> {
    const { programIncidentsPort } = this.options;
    const { clientId, versionNumber } = published;

    try {
      const warnings = await this.warningsOf(published);

      programIncidentsPort.programPublished({
        clientId,
        versionNumber,
        warningCounts: this.countsByCode(warnings),
      });
    } catch (error) {
      programIncidentsPort.publicationWarningsNotCounted({
        clientId,
        versionNumber,
        error,
      });
    }
  }

  private async warningsOf({
    clientId,
    coachAccountId,
    level,
    content,
  }: PublishedContent): Promise<(PublishWarning | NutritionWarning)[]> {
    const { clientAllergensPort, foodAllergensPort, libraryExercisesPort } =
      this.options;
    const clientAllergens = await clientAllergensPort.allergensOf(clientId);
    const foodAllergens = await foodAllergensPort.allergensOf({
      coachAccountId,
      foodIds: PlacedNutritionIds.usedBy(content).foodIds,
    });
    const libraryExercises = await libraryExercisesPort.listFor(coachAccountId);

    return [
      ...PublishWarnings.of(content.plan.blocks, {
        level,
        exercisesById: new Map(
          libraryExercises.map((exercise) => [exercise.id, exercise]),
        ),
      }),
      ...NutritionWarnings.of({
        mealPlan: content.nutrition?.mealPlan,
        dailyCalories: content.nutrition?.dailyTargets?.dailyCalories ?? null,
        clientAllergens,
        foodAllergens,
      }),
    ];
  }

  private countsByCode(
    warnings: readonly (PublishWarning | NutritionWarning)[],
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const { code } of warnings) {
      counts[code] = (counts[code] ?? 0) + 1;
    }

    return counts;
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
