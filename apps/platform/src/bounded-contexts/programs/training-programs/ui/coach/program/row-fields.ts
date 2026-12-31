import {
  LEAST_SERVINGS,
  MealFilling,
  MOST_GRAMS,
  MOST_RIR,
  MOST_SERVINGS,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import type { Range } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";

export const RANGE_PROBLEM = "Use a number or a range like 8–12";
export const COUNT_PROBLEM = "Use a whole number";
export const REST_PROBLEM = "Use seconds or m:ss like 1:30";
export const RIR_PROBLEM = "Use one whole number, like 2";
export const WEIGHT_PROBLEM = "Use a weight in kg, or leave it empty";
export const GRAMS_PROBLEM = `Enter whole grams from 1 to ${MOST_GRAMS.toLocaleString("en-US")}`;
export const SERVINGS_PROBLEM = `Enter servings from ${LEAST_SERVINGS} to ${MOST_SERVINGS}, with up to two decimals`;

const RANGE_PATTERN = /^(\d+)(?:\s*[-–]\s*(\d+))?$/;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
const WEIGHT_PATTERN = /^\d+(?:[.,]\d+)?$/;
const SERVINGS_PATTERN = /^\d+(?:[.,]\d{1,2})?$/;
const MINUTES_PATTERN = /^(\d+):([0-5]\d)$/;
const SECONDS_PATTERN = /^(\d+)\s*s?$/;
const SECONDS_PER_MINUTE = 60;

function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();

  return WHOLE_NUMBER_PATTERN.test(trimmed) ? Number(trimmed) : null;
}

export function parseCount(text: string): number | null {
  const count = parseWholeNumber(text);

  return count !== null && count > 0 ? count : null;
}

export function parseGrams(text: string): number | null {
  const grams = parseCount(text);

  return grams !== null && grams <= MOST_GRAMS ? grams : null;
}

export function parseServings(text: string): number | null {
  const trimmed = text.trim();
  if (!SERVINGS_PATTERN.test(trimmed)) return null;
  const servings = Number(trimmed.replace(",", "."));

  return MealFilling.isServings(servings) ? servings : null;
}

export function parseRange(text: string): Range | null {
  const match = RANGE_PATTERN.exec(text.trim());
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === undefined ? min : Number(match[2]);

  return min <= max ? { min, max } : null;
}

export function parseRest(text: string): number | null {
  const trimmed = text.trim();
  const minutes = MINUTES_PATTERN.exec(trimmed);
  if (minutes) {
    return Number(minutes[1]) * SECONDS_PER_MINUTE + Number(minutes[2]);
  }
  const seconds = SECONDS_PATTERN.exec(trimmed);

  return seconds ? Number(seconds[1]) : null;
}

export function parseRir(text: string): number | null {
  const rir = parseWholeNumber(text);

  return rir !== null && rir <= MOST_RIR ? rir : null;
}

export function parseWeight(text: string): number | undefined | null {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  if (!WEIGHT_PATTERN.test(trimmed)) return null;
  const weight = Number(trimmed.replace(",", "."));

  return weight > 0 ? weight : null;
}

/** An empty field gives the value back to its suggestion, so it reads as no value rather than as text it refuses. */
export function parseOptional<Value>(
  parse: (text: string) => Value | null,
): (text: string) => Value | undefined | null {
  return (text) => (text.trim() === "" ? undefined : parse(text));
}
