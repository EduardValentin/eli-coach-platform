import type { Locator } from "@playwright/test";

const MONTHS_FORWARD = 2;
const MONTHS_BACK = 4;

type MonthButtons = { next: Locator; previous: Locator };

async function pressWhileMissing(
  day: Locator,
  button: Locator,
  presses: number,
): Promise<void> {
  for (
    let pressed = 0;
    pressed < presses && (await day.count()) === 0;
    pressed += 1
  ) {
    await button.click();
  }
}

export async function showMonthOfDay(
  day: Locator,
  { next, previous }: MonthButtons,
): Promise<void> {
  await pressWhileMissing(day, next, MONTHS_FORWARD);
  await pressWhileMissing(day, previous, MONTHS_BACK);
}
