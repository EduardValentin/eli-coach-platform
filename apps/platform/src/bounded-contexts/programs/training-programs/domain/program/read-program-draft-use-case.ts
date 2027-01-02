import type { ClockPort } from "../clock-port";
import { CalendarDay } from "./calendar-day";
import type {
  ClientAllergens,
  ClientAllergensPort,
} from "./client-allergens-port";
import type {
  ClientCoaching,
  ClientCoachingFacts,
  ClientCoachingPort,
} from "./client-coaching-port";
import type { ClientCycleFacts, ClientCyclePort } from "./client-cycle-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type {
  ClientNutritionFacts,
  ClientNutritionPort,
} from "./client-nutrition-port";
import type { ClientTimeZonePort } from "./client-time-zone-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { FoodAllergensPort } from "./food-allergens-port";
import { LibraryEquipment } from "./library-equipment";
import type { Equipment, LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import type { FoodAllergens } from "./nutrition-warnings";
import type { OwnFormula } from "./own-formula";
import type { OwnFormulasPort } from "./own-formulas-port";
import type {
  PlaceableNutrition,
  PlaceableNutritionPort,
} from "./placeable-nutrition-port";
import { PlacedNutritionIds } from "./placed-nutrition-ids";
import type { Program, PublishedPlan } from "./program";
import type { Block, ProgramContent } from "./program-content";
import { ProgramSetup } from "./program-setup";
import type { ProgramStorePort } from "./program-store-port";
import type { ProgramWorkStartPort } from "./program-work-start-port";
import type { BlockSetup } from "./program-suggestions";
import type { DraftReading } from "./program-version";
import type { ClientLevel, ProgramLanguage } from "./vocabulary";
import type { ZonedDaysPort } from "./zoned-days-port";

type PublishedPlanReading = {
  plan: PublishedPlan;
  blocks: Block[];
};

export type DraftNutritionFacts = Omit<ClientNutritionFacts, "dateOfBirth"> & {
  ageYears: number;
};

export type DraftCycle = ClientCycleFacts & { today: string };

type ReadProgramDraftCommand = { clientId: string; coachAccountId: string };

export type ProgramDraftReading =
  | { status: "unknown-client" | "no-draft" }
  | { status: "no-program"; client: ClientIdentity }
  | {
      status: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      level: ClientLevel;
      language: ProgramLanguage;
      draft: DraftReading;
      startingBlockSetup: BlockSetup;
      libraryExercises: LibraryExercise[];
      nutritionLibrary: PlaceableNutrition;
      clientAllergens: ClientAllergens;
      foodAllergens: FoodAllergens;
      coachingFacts: ClientCoachingFacts | null;
      nutritionFacts: DraftNutritionFacts;
      ownFormulas: OwnFormula[];
      cycle: DraftCycle;
      libraryEquipment: Equipment[];
      publishOpensAt: Date | null;
      now: Date;
      dayOne: Date | null;
      publishedPlan: PublishedPlanReading | null;
    };

type ReadProgramDraftUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  clientCoachingPort: Pick<ClientCoachingPort, "find">;
  clientNutritionPort: ClientNutritionPort;
  clientAllergensPort: ClientAllergensPort;
  foodAllergensPort: Pick<FoodAllergensPort, "allergensOf">;
  clientCyclePort: ClientCyclePort;
  clientTimeZonePort: ClientTimeZonePort;
  zonedDaysPort: ZonedDaysPort;
  libraryExercisesPort: LibraryExercisesPort;
  placeableNutritionPort: Pick<PlaceableNutritionPort, "listFor">;
  ownFormulasPort: Pick<OwnFormulasPort, "list">;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  programWorkStartPort: ProgramWorkStartPort;
  clockPort: ClockPort;
};

const UNAPPROVED_COACHING_FACTS: ClientCoachingFacts = {
  goal: null,
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  equipment: [],
  trainingPlace: null,
  limitations: "",
};

export class ReadProgramDraftUseCase {
  constructor(private readonly options: ReadProgramDraftUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
  }: ReadProgramDraftCommand): Promise<ProgramDraftReading> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      clientCoachingPort,
      clientNutritionPort,
      clientAllergensPort,
      foodAllergensPort,
      libraryExercisesPort,
      placeableNutritionPort,
      ownFormulasPort,
      programStorePort,
      programWorkStartPort,
      clockPort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const program = await programStorePort.findByClientId(clientId);

    if (!program) {
      return { status: "no-program", client };
    }

    const draft = program.draft();

    if (!draft) {
      return { status: "no-draft" };
    }

    const coachingFacts = this.approvedFactsOf(
      await clientCoachingPort.find(clientId),
    );
    const now = clockPort.now();
    const nutritionLibrary =
      await placeableNutritionPort.listFor(coachAccountId);

    return {
      status: "draft",
      client,
      coachingEnded: await coachingEndedPort.hasEnded(clientId),
      level: program.level,
      language: program.language,
      draft,
      startingBlockSetup: this.startingBlockSetupOf(program, coachingFacts),
      libraryExercises: await libraryExercisesPort.listFor(coachAccountId),
      nutritionLibrary,
      clientAllergens: await clientAllergensPort.allergensOf(clientId),
      foodAllergens: await foodAllergensPort.allergensOf({
        coachAccountId,
        foodIds: this.placedOrPlaceableFoodIds(draft.content, nutritionLibrary),
      }),
      coachingFacts,
      nutritionFacts: this.nutritionFactsAt(
        now,
        await clientNutritionPort.factsOf(clientId),
      ),
      ownFormulas: await ownFormulasPort.list(coachAccountId),
      cycle: await this.cycleAt(now, clientId),
      libraryEquipment: LibraryEquipment.coveredBy(
        coachingFacts?.equipment ?? [],
      ),
      publishOpensAt: await programWorkStartPort.workStartOf(clientId),
      now,
      dayOne: program.dayOne,
      publishedPlan: await this.publishedPlanOf(program),
    };
  }

  /** A food the coach places later is asked about too, so its allergens are known without another reading. */
  private placedOrPlaceableFoodIds(
    content: ProgramContent,
    { foods, recipes }: PlaceableNutrition,
  ): string[] {
    const placeable = [
      ...foods,
      ...recipes.flatMap(({ ingredients }) => ingredients),
    ];

    return [
      ...new Set([
        ...PlacedNutritionIds.usedBy(content).foodIds,
        ...placeable.map(({ foodId }) => foodId),
      ]),
    ];
  }

  private async publishedPlanOf(
    program: Program,
  ): Promise<PublishedPlanReading | null> {
    const published = program.publishedReading();

    if (!published) {
      return null;
    }

    return {
      plan: published.plan,
      blocks: published.content.plan.blocks,
    };
  }

  private nutritionFactsAt(
    now: Date,
    { dateOfBirth, ...facts }: ClientNutritionFacts,
  ): DraftNutritionFacts {
    return { ...facts, ageYears: this.completedYears(dateOfBirth, now) };
  }

  private async cycleAt(now: Date, clientId: string): Promise<DraftCycle> {
    const { clientCyclePort, clientTimeZonePort } = this.options;
    const facts = await clientCyclePort.factsOf(clientId);
    const timeZone = await clientTimeZonePort.timeZoneOf(clientId);

    return { ...facts, today: this.dayIn(timeZone, now).toIso() };
  }

  private dayIn(timeZone: string | null, instant: Date): CalendarDay {
    const zonedDay =
      timeZone === null
        ? null
        : this.options.zonedDaysPort.dayOf(instant, timeZone);

    return (
      zonedDay ??
      CalendarDay.of(
        instant.getUTCFullYear(),
        instant.getUTCMonth() + 1,
        instant.getUTCDate(),
      )
    );
  }

  private completedYears(dateOfBirth: string, now: Date): number {
    const [birthYear, birthMonth, birthDay] = dateOfBirth
      .split("-")
      .map(Number);
    const month = now.getUTCMonth() + 1;
    const hadBirthday =
      month > birthMonth ||
      (month === birthMonth && now.getUTCDate() >= birthDay);

    return now.getUTCFullYear() - birthYear - (hadBirthday ? 0 : 1);
  }

  private approvedFactsOf({
    answers,
  }: ClientCoaching): ClientCoachingFacts | null {
    return answers.status === "approved" ? answers.coachingFacts : null;
  }

  private startingBlockSetupOf(
    program: Program,
    coachingFacts: ClientCoachingFacts | null,
  ): BlockSetup {
    const { splitShape, trainingDays, sessionMinutes, dailySteps } =
      ProgramSetup.startingValues(coachingFacts ?? UNAPPROVED_COACHING_FACTS);

    return {
      splitShape,
      trainingDays,
      sessionMinutes,
      dailySteps,
      language: program.language,
    };
  }
}
