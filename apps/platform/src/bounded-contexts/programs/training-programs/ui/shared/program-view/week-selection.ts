import { useSearchParamsWriter } from "~/shared/design-system/lib";

import {
  WEEKDAYS,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

type WeekChoice = { week: number | null; day: Weekday | null };

/** The week and day a reader chose; `null` leaves the choice to the week the page opens on and its default day. */
export type WeekSelection = WeekChoice & {
  choose: (change: Partial<WeekChoice>) => void;
};

const WEEK_PARAM = "week";
const DAY_PARAM = "day";

function weekdayOf(value: string | null): Weekday | null {
  return WEEKDAYS.find((weekday) => weekday === value) ?? null;
}

function weekOf(value: string | null): number | null {
  const week = Number(value);

  return value !== null && Number.isInteger(week) ? week : null;
}

function withParam(
  params: URLSearchParams,
  name: string,
  value: string | null,
) {
  if (value === null) params.delete(name);
  else params.set(name, value);
}

/** The choice kept in the address as `week` and `day`; a choice replaces the history entry, so Back leaves the page. */
export function useUrlWeekSelection(): WeekSelection {
  const { searchParams, replaceSearchParams } = useSearchParamsWriter();
  const choice: WeekChoice = {
    week: weekOf(searchParams.get(WEEK_PARAM)),
    day: weekdayOf(searchParams.get(DAY_PARAM)),
  };

  function choose(change: Partial<WeekChoice>) {
    const next = { ...choice, ...change };
    replaceSearchParams((params) => {
      withParam(
        params,
        WEEK_PARAM,
        next.week === null ? null : String(next.week),
      );
      withParam(params, DAY_PARAM, next.day);
    });
  }

  return { ...choice, choose };
}
