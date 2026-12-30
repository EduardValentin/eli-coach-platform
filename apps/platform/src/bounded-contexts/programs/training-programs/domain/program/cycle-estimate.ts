import { CalendarDay } from "./calendar-day";
import {
  type CycleDay,
  type CycleDetails,
  type CyclePhase,
  type CyclePhasePort,
} from "./cycle-phase-port";

const SHORTEST_CYCLE_DAYS = 15;
const LONGEST_CYCLE_DAYS = 90;
const LAST_MENSTRUAL_DAY = 5;
const LUTEAL_STARTS_DAYS_BEFORE_END = 13;
const OVULATORY_STARTS_DAYS_BEFORE_END = 16;

export class CycleEstimate implements CyclePhasePort {
  static allowsCycleLength(days: number): boolean {
    return (
      Number.isInteger(days) &&
      days >= SHORTEST_CYCLE_DAYS &&
      days <= LONGEST_CYCLE_DAYS
    );
  }

  cycleDayOn(details: CycleDetails | null, date: CalendarDay): CycleDay | null {
    if (!details || !CycleEstimate.allowsCycleLength(details.cycleLengthDays)) {
      return null;
    }
    const start = CalendarDay.fromIso(details.lastPeriodStart);
    if (!start) {
      return null;
    }

    const length = details.cycleLengthDays;
    const day = (((start.daysUntil(date) % length) + length) % length) + 1;

    return { day, phase: this.phaseOfDay(day, length) };
  }

  private phaseOfDay(day: number, cycleLengthDays: number): CyclePhase {
    if (day >= cycleLengthDays - LUTEAL_STARTS_DAYS_BEFORE_END) {
      return "luteal";
    }
    if (day <= LAST_MENSTRUAL_DAY) {
      return "menstrual";
    }
    if (day >= cycleLengthDays - OVULATORY_STARTS_DAYS_BEFORE_END) {
      return "ovulatory";
    }

    return "follicular";
  }
}
