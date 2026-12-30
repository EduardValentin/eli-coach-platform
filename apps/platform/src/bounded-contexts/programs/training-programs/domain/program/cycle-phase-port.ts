import { type CalendarDay } from "./calendar-day";

export const CYCLE_PHASES = [
  "menstrual",
  "follicular",
  "ovulatory",
  "luteal",
] as const;

export type CyclePhase = (typeof CYCLE_PHASES)[number];

export type CycleDetails = {
  lastPeriodStart: string;
  cycleLengthDays: number;
};

export type CycleDay = { day: number; phase: CyclePhase };

export interface CyclePhasePort {
  cycleDayOn(details: CycleDetails | null, date: CalendarDay): CycleDay | null;
}
