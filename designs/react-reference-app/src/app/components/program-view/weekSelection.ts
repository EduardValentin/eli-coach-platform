import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { WEEKDAYS, type Weekday } from '../../domain/program';

type WeekChoice = { week: number | null; day: Weekday | null };

export type WeekSelection = WeekChoice & { choose: (change: Partial<WeekChoice>) => void };

const WEEK_PARAM = 'week';
const DAY_PARAM = 'day';
const NO_CHOICE: WeekChoice = { week: null, day: null };

function weekdayOf(value: string | null): Weekday | null {
  return WEEKDAYS.find(weekday => weekday === value) ?? null;
}

function weekOf(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const week = Number(value);
  return Number.isInteger(week) ? week : null;
}

function withParam(params: URLSearchParams, name: string, value: string | null) {
  if (value === null) params.delete(name);
  else params.set(name, value);
}

export function useUrlWeekSelection(): WeekSelection {
  const [searchParams, setSearchParams] = useSearchParams();
  const choice: WeekChoice = {
    week: weekOf(searchParams.get(WEEK_PARAM)),
    day: weekdayOf(searchParams.get(DAY_PARAM)),
  };

  function choose(change: Partial<WeekChoice>) {
    const next = { ...choice, ...change };
    const params = new URLSearchParams(searchParams);
    withParam(params, WEEK_PARAM, next.week === null ? null : String(next.week));
    withParam(params, DAY_PARAM, next.day);
    setSearchParams(params, { replace: true, flushSync: true });
  }

  return { ...choice, choose };
}

export function useLocalWeekSelection(): WeekSelection {
  const [choice, setChoice] = useState(NO_CHOICE);
  return { ...choice, choose: change => setChoice(current => ({ ...current, ...change })) };
}
