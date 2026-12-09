import type { Page } from "@playwright/test";

const DRAG_STEPS = 30;

export type Point = { x: number; y: number };

export async function dragBetween(
  page: Page,
  from: Point,
  to: Point,
): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let step = 1; step <= DRAG_STEPS; step += 1) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * step) / DRAG_STEPS,
      from.y + ((to.y - from.y) * step) / DRAG_STEPS,
    );
  }
  await page.mouse.up();
}
