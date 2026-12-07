import { clerk } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";

// Clerk's script is injected only once hydration has started, so a loaded Clerk means a click reaches the button's handler.
export async function untilClerkButtonsRespond(page: Page): Promise<void> {
  await clerk.loaded({ page });
}
