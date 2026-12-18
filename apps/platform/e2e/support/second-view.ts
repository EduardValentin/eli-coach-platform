import type { Browser, Page } from "@playwright/test";

export async function viewFrom(
  signedIn: Page,
  view: { browser: Browser; appUrl: string; timeZone: string; path: string },
): Promise<Page> {
  const context = await view.browser.newContext({
    baseURL: view.appUrl,
    storageState: await signedIn.context().storageState(),
    timezoneId: view.timeZone,
  });
  const page = await context.newPage();

  await page.goto(view.path);

  return page;
}
