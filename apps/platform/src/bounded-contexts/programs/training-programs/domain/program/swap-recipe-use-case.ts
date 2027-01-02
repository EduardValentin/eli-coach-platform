import type { ClockPort } from "../clock-port";
import type { AllergenFactsReading } from "./allergen-facts-reading";
import type { OwnClientPort } from "./own-client-port";
import { PlanCalendar } from "./plan-calendar";
import type { Program, PublishedPlan } from "./program";
import type { ProgramIncidentsPort } from "./program-incidents-port";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipeSwapsPort } from "./recipe-swaps-port";
import type { SwapDay, SwapDayReading } from "./swap-day";
import { VersionOnDay } from "./version-on-day";
import type { ZonedDaysPort } from "./zoned-days-port";

type SwapRecipeCommand = {
  authSubjectId: string;
  versionNumber: number;
  day: string;
  placedRecipeId: string;
  alternativeId: string;
};

export type SwapRecipeResult =
  "swapped" | "day-passed" | "plan-changed" | "not-offered";

type SwapRecipeUseCaseOptions = {
  ownClientPort: OwnClientPort;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  swapDayReading: SwapDayReading;
  allergenFactsReading: AllergenFactsReading;
  zonedDaysPort: ZonedDaysPort;
  recipeSwapsPort: Pick<RecipeSwapsPort, "record">;
  programIncidentsPort: Pick<ProgramIncidentsPort, "recipeSwapped">;
  clockPort: ClockPort;
};

export class SwapRecipeUseCase {
  constructor(private readonly options: SwapRecipeUseCaseOptions) {}

  async execute({
    authSubjectId,
    versionNumber,
    day,
    placedRecipeId,
    alternativeId,
  }: SwapRecipeCommand): Promise<SwapRecipeResult> {
    const {
      ownClientPort,
      programStorePort,
      swapDayReading,
      allergenFactsReading,
      recipeSwapsPort,
      programIncidentsPort,
      clockPort,
    } = this.options;
    const clientId = await ownClientPort.clientIdOf(authSubjectId);
    const program = clientId
      ? await programStorePort.findByClientId(clientId)
      : null;
    const plan = program?.publishedPlan();

    if (!program || !plan) {
      return "plan-changed";
    }

    const swapDay = await swapDayReading.of({
      clientId: program.clientId,
      day,
    });

    if (!swapDay) {
      return "day-passed";
    }
    if (this.versionShownOn(swapDay, program, plan) !== versionNumber) {
      return "plan-changed";
    }

    const offered = program.offersAlternative(
      {
        versionNumber,
        weekday: swapDay.day.weekday(),
        placedRecipeId,
        alternativeId,
      },
      await allergenFactsReading.of(program),
    );

    if (!offered) {
      return "not-offered";
    }

    const swap = {
      versionNumber,
      day: swapDay.day.toIso(),
      placedRecipeId,
      alternativeId,
    };
    await recipeSwapsPort.record({
      ...swap,
      programId: program.id,
      swappedAt: clockPort.now(),
    });
    programIncidentsPort.recipeSwapped({ ...swap, clientId: program.clientId });

    return "swapped";
  }

  /** The version in force on the day on her calendar; null when her plan does not cover the day. */
  private versionShownOn(
    { day, timeZone }: SwapDay,
    program: Program,
    plan: PublishedPlan,
  ): number | null {
    const { zonedDaysPort } = this.options;
    const dayOne = zonedDaysPort.dayOf(plan.dayOne, timeZone);

    if (!dayOne) {
      return null;
    }

    const calendar = PlanCalendar.of(
      dayOne,
      plan.blocks.map(({ weeks }) => weeks),
    );

    if (calendar.positionOn(day).status !== "in-plan") {
      return null;
    }

    return VersionOnDay.of(
      program.versionListing().flatMap(({ number, publishedAt }) => {
        const publishDay =
          publishedAt && zonedDaysPort.dayOf(publishedAt, timeZone);

        return publishDay ? [{ number, publishDay }] : [];
      }),
      day,
    );
  }
}
