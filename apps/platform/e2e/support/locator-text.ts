import { expect, type Locator } from "@playwright/test";

export const HYDRATION_RETRY_TIMEOUT_MS = 1_000;

export type WithinHydration = { timeout: number };

export async function actUntil(
  act: () => Promise<void>,
  effect: (within: WithinHydration) => Promise<void>,
): Promise<void> {
  await expect(async () => {
    await act();
    await effect({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
  }).toPass();
}

export async function clickUntil(
  target: Locator,
  effect: (within: WithinHydration) => Promise<void>,
): Promise<void> {
  await actUntil(() => target.click(), effect);
}

/** Leaves an open disclosure open, where another click would close it. */
export async function expandIfCollapsed(trigger: Locator): Promise<void> {
  await actUntil(
    async () => {
      if ((await trigger.getAttribute("aria-expanded")) === "false") {
        await trigger.click();
      }
    },
    (within) =>
      expect(trigger).toHaveAttribute("aria-expanded", "true", within),
  );
}

export function escapedPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function countOf(count: number, noun: string): string {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}
