import {
  CalendarDay,
  FormTurn,
  type NextSend,
} from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import { instantToWallClock } from "~/shared/clock/wall-clock";

export type NextSendView =
  { kind: "weekly-call"; at: string } | { kind: "plan-week"; day: string };

export type CheckInFormFactsView = {
  state: "form";
  now: string;
  dayOne: string;
  nextWeeklyCall: { id: string; startsAt: string } | null;
  sentForms: {
    weeklyCallId: string | null;
    planWeek: number;
    sentAt: string;
  }[];
};

export type OwnCheckInFormView = { state: "no-form" } | CheckInFormFactsView;

export type CheckInFormStandingView =
  { status: "open" } | { status: "sent"; nextSend: NextSendView };

const UTC = "UTC";

export function presentNextSend(nextSend: NextSend): NextSendView {
  return nextSend.kind === "weekly-call"
    ? { kind: "weekly-call", at: nextSend.at.toISOString() }
    : { kind: "plan-week", day: nextSend.day.toIsoDate() };
}

export function checkInFormStandingOf(
  facts: CheckInFormFactsView,
  timeZone: string,
): CheckInFormStandingView {
  const turn = turnOf(facts, canonicalZoneOf(timeZone));
  const standing = turn.standingAmong(facts.sentForms);

  return standing.status === "open"
    ? standing
    : { status: "sent", nextSend: presentNextSend(standing.nextSend) };
}

export function isCheckInFormDue(
  facts: CheckInFormFactsView,
  timeZone: string,
): boolean {
  const zone = canonicalZoneOf(timeZone);

  return turnOf(facts, zone).isFormDueAmong(
    facts.sentForms.map(({ weeklyCallId, planWeek, sentAt }) => ({
      weeklyCallId,
      planWeek,
      sentOn: calendarDayOf(sentAt, zone),
    })),
  );
}

function turnOf(facts: CheckInFormFactsView, zone: string): FormTurn {
  return FormTurn.at({
    nextWeeklyCall: facts.nextWeeklyCall && {
      id: facts.nextWeeklyCall.id,
      startsAt: new Date(facts.nextWeeklyCall.startsAt),
    },
    dayOne: calendarDayOf(facts.dayOne, zone),
    today: calendarDayOf(facts.now, zone),
  });
}

function calendarDayOf(instant: string, timeZone: string): CalendarDay {
  const { year, month, day } = instantToWallClock(new Date(instant), timeZone);

  return CalendarDay.of(year, month, day);
}

export function canonicalZoneOf(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions()
      .timeZone;
  } catch (error) {
    if (error instanceof RangeError) {
      return UTC;
    }

    throw error;
  }
}
