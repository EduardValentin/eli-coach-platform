import { type CalendarDay } from "./calendar-day";

export type WeeklyCall = { id: string; startsAt: Date };
export type SentForm = {
  id: string;
  sendId: string;
  weeklyCallId: string | null;
  planWeek: number;
  sentAt: Date;
};
export type NextSend =
  { kind: "weekly-call"; at: Date } | { kind: "plan-week"; day: CalendarDay };
export type FormStanding =
  { status: "open" } | { status: "sent"; nextSend: NextSend };

type CountedForm = Pick<SentForm, "weeklyCallId" | "planWeek">;
type DatedForm = CountedForm & { sentOn: CalendarDay };
type TurnFacts = {
  nextWeeklyCall: WeeklyCall | null;
  dayOne: CalendarDay;
  today: CalendarDay;
};

const DAYS_PER_WEEK = 7;
const DAYS_UNTIL_DUE = 14;

export class FormTurn {
  readonly weeklyCallId: string | null;
  private readonly nextWeeklyCall: WeeklyCall | null;
  private readonly dayOne: CalendarDay;
  private readonly today: CalendarDay;

  private constructor(
    facts: TurnFacts,
    readonly planWeek: number,
  ) {
    this.nextWeeklyCall = facts.nextWeeklyCall;
    this.dayOne = facts.dayOne;
    this.today = facts.today;
    this.weeklyCallId = facts.nextWeeklyCall?.id ?? null;
  }

  static at(facts: TurnFacts): FormTurn {
    const weeksSinceDayOne = Math.floor(
      facts.dayOne.daysUntil(facts.today) / DAYS_PER_WEEK,
    );

    return new FormTurn(facts, Math.max(1, weeksSinceDayOne + 1));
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

  isFormDueAmong(sentForms: readonly DatedForm[]): boolean {
    return (
      this.standingAmong(sentForms).status === "open" &&
      this.daysSinceLastForm(sentForms) >= DAYS_UNTIL_DUE
    );
  }

  private daysSinceLastForm(sentForms: readonly DatedForm[]): number {
    return sentForms.length === 0
      ? this.dayOne.daysUntil(this.today)
      : Math.min(...sentForms.map((form) => form.sentOn.daysUntil(this.today)));
  }
}
