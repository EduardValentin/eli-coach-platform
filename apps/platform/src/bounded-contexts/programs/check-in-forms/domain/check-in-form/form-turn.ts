import { type CalendarDay } from "./calendar-day";

export type WeeklyCall = { id: string; startsAt: Date };
export type SentForm = {
  id: string;
  sendId: string;
  weeklyCallId: string | null;
  planWeek: number;
};
export type NextSend =
  { kind: "weekly-call"; at: Date } | { kind: "plan-week"; day: CalendarDay };
export type FormStanding =
  { status: "open" } | { status: "sent"; nextSend: NextSend };

type CountedForm = Pick<SentForm, "weeklyCallId" | "planWeek">;

const DAYS_PER_WEEK = 7;

export class FormTurn {
  readonly weeklyCallId: string | null;

  private constructor(
    private readonly nextWeeklyCall: WeeklyCall | null,
    private readonly dayOne: CalendarDay,
    readonly planWeek: number,
  ) {
    this.weeklyCallId = nextWeeklyCall?.id ?? null;
  }

  static at(facts: {
    nextWeeklyCall: WeeklyCall | null;
    dayOne: CalendarDay;
    today: CalendarDay;
  }): FormTurn {
    const weeksSinceDayOne = Math.floor(
      facts.dayOne.daysUntil(facts.today) / DAYS_PER_WEEK,
    );

    return new FormTurn(
      facts.nextWeeklyCall,
      facts.dayOne,
      Math.max(1, weeksSinceDayOne + 1),
    );
  }

  standingAmong(sentForms: readonly CountedForm[]): FormStanding {
    const call = this.nextWeeklyCall;
    if (call) {
      return sentForms.some((form) => form.weeklyCallId === call.id)
        ? {
            status: "sent",
            nextSend: { kind: "weekly-call", at: call.startsAt },
          }
        : { status: "open" };
    }

    return sentForms.some((form) => form.planWeek === this.planWeek)
      ? {
          status: "sent",
          nextSend: {
            kind: "plan-week",
            day: this.dayOne.addDays(this.planWeek * DAYS_PER_WEEK),
          },
        }
      : { status: "open" };
  }
}
