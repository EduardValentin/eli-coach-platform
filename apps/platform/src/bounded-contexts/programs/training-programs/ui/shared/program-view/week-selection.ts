import { useState } from "react";
import { useLocation } from "react-router";

import {
  WEEKDAYS,
  type Weekday,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

/** `not-a-weekday` is a day the address names that no week has. */
export type ChosenDay = Weekday | "not-a-weekday" | null;

export type ProgramView = "training" | "nutrition";

type WeekChoice = {
  week: number | null;
  day: ChosenDay;
  view: ProgramView;
};

/** The week, day and view a reader chose; a `null` week or day leaves the choice to the week the page opens on and its default day. */
export type WeekSelection = WeekChoice & {
  choose: (change: Partial<WeekChoice>) => void;
};

/** A choice belongs to the router location it was made on; a later router navigation answers for itself. */
type ChoiceOnLocation = { locationKey: string; choice: WeekChoice };

const WEEK_PARAM = "week";
const DAY_PARAM = "day";
const VIEW_PARAM = "view";

function dayOf(value: string | null): ChosenDay {
  if (value === null || value.trim() === "") return null;

  return WEEKDAYS.find((weekday) => weekday === value) ?? "not-a-weekday";
}

function weekOf(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const week = Number(value);

  return Number.isInteger(week) ? week : null;
}

function viewOf(value: string | null): ProgramView {
  return value === "nutrition" ? "nutrition" : "training";
}

export function weekSearch(week: number): string {
  return `?${WEEK_PARAM}=${week}`;
}

function choiceIn(search: string): WeekChoice {
  const params = new URLSearchParams(search);

  return {
    week: weekOf(params.get(WEEK_PARAM)),
    day: dayOf(params.get(DAY_PARAM)),
    view: viewOf(params.get(VIEW_PARAM)),
  };
}

function withParam(
  params: URLSearchParams,
  name: string,
  value: string | null,
) {
  if (value === null) params.delete(name);
  else params.set(name, value);
}

/**
 * Rewrites the address without a router navigation: a router navigation on a
 * page with params asks the server for the route manifest, which fails offline.
 */
function writeChoiceInPlace(choice: WeekChoice) {
  const { pathname, search, hash } = window.location;
  const params = new URLSearchParams(search);
  withParam(
    params,
    WEEK_PARAM,
    choice.week === null ? null : String(choice.week),
  );
  withParam(params, DAY_PARAM, choice.day);
  withParam(
    params,
    VIEW_PARAM,
    choice.view === "training" ? null : choice.view,
  );
  const query = params.toString();

  window.history.replaceState(
    window.history.state,
    "",
    `${pathname}${query ? `?${query}` : ""}${hash}`,
  );
}

/** The choice kept in the address as `week`, `day` and `view`; a choice replaces the history entry, so Back leaves the page. */
export function useUrlWeekSelection(): WeekSelection {
  const location = useLocation();
  const [chosen, setChosen] = useState<ChoiceOnLocation | null>(null);
  const choice =
    chosen?.locationKey === location.key
      ? chosen.choice
      : choiceIn(location.search);

  function choose(change: Partial<WeekChoice>) {
    const next = { ...choice, ...change };
    writeChoiceInPlace(next);
    setChosen({ locationKey: location.key, choice: next });
  }

  return { ...choice, choose };
}
