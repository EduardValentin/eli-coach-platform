import type { Locator, Page } from "@playwright/test";

const NEXT_MONTH = /next month/i;
const PREVIOUS_MONTH = /previous month/i;
const MONTHS_FORWARD = 2;
const MONTHS_BACK = 4;

export async function pressNextMonthWhile(
  calendar: Page | Locator,
  stillLooking: () => Promise<boolean>,
): Promise<void> {
  const next = calendar.getByRole("button", { name: NEXT_MONTH });

  for (
    let pressed = 0;
    pressed < MONTHS_FORWARD && (await stillLooking());
    pressed += 1
  ) {
    await next.click();
  }
}

export async function showMonthOfDay(
  day: Locator,
  calendar: Page | Locator,
): Promise<void> {
  const missing = async () => (await day.count()) === 0;
  const previous = calendar.getByRole("button", { name: PREVIOUS_MONTH });

  await pressNextMonthWhile(calendar, missing);
  for (
    let pressed = 0;
    pressed < MONTHS_BACK && (await missing());
    pressed += 1
  ) {
    await previous.click();
  }
}
