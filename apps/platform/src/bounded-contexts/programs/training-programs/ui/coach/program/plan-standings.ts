import type { ProgramDraftView } from "~/bounded-contexts/programs/training-programs/public/program-draft";
import type {
  BlockStanding,
  CalendarDay,
  PlaceRefusal,
  PlanCalendar,
  PlanUnderWay,
  Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** What the builder shows and allows for one block of a plan under way; `refusals` are the place refusals naming it. */
export type BlockPlace = {
  standing: BlockStanding;
  weeksFloor: number | null;
  refusesDeload: boolean;
  refusals: readonly PlaceRefusal[];
};

export type PlanDating = {
  dayOne: CalendarDay;
  checkInWeekday: Weekday | null;
  today: CalendarDay;
};

type StandingClient = Pick<
  Extract<ProgramDraftView, { state: "draft" }>["client"],
  "firstName" | "gender"
>;

/** A later draft's blocks read against the published plan she is following; a draft of version 1 has none. */
export type PlanStandings = {
  places: readonly BlockPlace[];
  firstFreePlace: number;
  placeRefusals: readonly PlaceRefusal[];
  dating: PlanDating;
  client: StandingClient;
};

export type BlockUnderWay = { place: BlockPlace; client: StandingClient };

/** The published plan she is following: `calendar` dates its weeks as published. */
export type DatedPlan = {
  plan: PlanUnderWay;
  dating: PlanDating;
  calendar: PlanCalendar;
};

export function hasEnded(
  standings: PlanStandings | undefined,
  index: number,
): boolean {
  return standings?.places[index]?.standing.status === "ended";
}
