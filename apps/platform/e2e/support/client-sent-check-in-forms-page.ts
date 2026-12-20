import { expect, type Locator, type Page } from "@playwright/test";

import {
  CLIENT_SENT_CHECK_IN_FORMS_PATH,
  sentCheckInFormPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { tabTo } from "./keyboard";
import { expectImageLoaded } from "./loaded-images";

const LIST_TITLE = "Sent check-in forms";
const SENT_FORM_TITLE = "Check-in form";
const BACK_TO_LIST = "Sent check-in forms";
const DAY_LOCALE = "en-GB";
const EDGE_INSET_PX = 8;

export type SentFormExpectation = {
  subtitle: string;
  answers: readonly string[];
  files: readonly string[];
};

/** As the list's row and the sent form's subtitle name a moment, such as "Saturday, 19 December 2026 at 6:42 PM". */
export function sentMomentOf(sentAt: Date, timeZone: string): string {
  const dayParts = new Intl.DateTimeFormat(DAY_LOCALE, {
    day: "numeric",
    month: "long",
    timeZone,
    weekday: "long",
    year: "numeric",
  }).formatToParts(sentAt);
  const day = (type: Intl.DateTimeFormatPartTypes) =>
    dayParts.find((part) => part.type === type)?.value ?? "";
  const clock = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: true,
    minute: "2-digit",
    timeZone,
  })
    .format(sentAt)
    .replace(/\s/g, " ");

  return `${day("weekday")}, ${day("day")} ${day("month")} ${day("year")} at ${clock}`;
}

export class ClientSentCheckInFormsPage {
  constructor(private readonly page: Page) {}

  private get main(): Locator {
    return this.page.getByRole("main");
  }

  private rowLink(name: string): Locator {
    return this.main.getByRole("link", { name, exact: true });
  }

  private get viewer(): Locator {
    return this.page.getByRole("dialog");
  }

  async expectList(rows: readonly string[]): Promise<void> {
    await expect(this.page).toHaveURL(
      (url) => url.pathname === CLIENT_SENT_CHECK_IN_FORMS_PATH,
    );
    await expect(
      this.main.getByRole("heading", { name: LIST_TITLE, exact: true }),
    ).toBeVisible();
    await expect(
      this.main
        .getByRole("list")
        .getByRole("link")
        .filter({ hasText: /\d{4}/ }),
    ).toHaveCount(rows.length);
    for (const row of rows) {
      await expect(this.rowLink(row)).toBeVisible();
    }
  }

  /** None of her typed answers sits in the browser's storage. */
  async expectNothingStoredInBrowser(
    answers: readonly string[],
  ): Promise<void> {
    const stored = await this.page.evaluate(() =>
      [localStorage, sessionStorage].flatMap((storage) =>
        Object.keys(storage).flatMap((key) => [
          key,
          storage.getItem(key) ?? "",
        ]),
      ),
    );
    const joined = stored.join("\n");

    for (const answer of answers) {
      expect(joined).not.toContain(answer);
    }
  }

  async openRowByKeyboard(name: string): Promise<void> {
    await tabTo(this.page, this.rowLink(name));
    await this.page.keyboard.press("Enter");
  }

  async expectSentForm(expected: SentFormExpectation): Promise<void> {
    await expect(this.page).toHaveURL((url) =>
      url.pathname.startsWith(`${sentCheckInFormPath("")}`),
    );
    await expect(
      this.main.getByRole("heading", { name: SENT_FORM_TITLE, exact: true }),
    ).toBeVisible();
    await expect(
      this.main.getByText(expected.subtitle, { exact: true }),
    ).toBeVisible();
    for (const answer of expected.answers) {
      await expect(this.main.getByText(answer, { exact: true })).toBeVisible();
    }
    for (const file of expected.files) {
      await expect(this.main.getByText(file, { exact: true })).toBeVisible();
    }
    await expect(this.page.getByRole("textbox")).toHaveCount(0);
  }

  /** Taps the file's card at its far edge, away from its name. */
  async tapFileCard(name: string): Promise<void> {
    const card = this.main
      .getByRole("listitem")
      .filter({ has: this.page.getByText(name, { exact: true }) });
    const box = await card.boundingBox();
    if (!box) throw new Error(`The card of ${name} is not on the page.`);

    await card.click({
      position: { x: box.width - EDGE_INSET_PX, y: box.height / 2 },
    });
  }

  async expectDownloadByTappingItsCard(name: string): Promise<void> {
    const download = this.page.waitForEvent("download");
    await this.tapFileCard(name);

    expect((await download).suggestedFilename()).toBe(name);
  }

  async expectViewerShows(name: string): Promise<void> {
    await expect(this.viewer).toBeVisible();
    await expect(this.viewer).toHaveAccessibleName(
      new RegExp(`^${name.replace(/\./g, "\\.")} · 1 of 1$`),
    );
    await expectImageLoaded(
      this.viewer.getByRole("img", { name, exact: true }),
    );
  }

  async closeViewer(): Promise<void> {
    await this.viewer
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(this.viewer).toHaveCount(0);
  }

  async goBackToList(): Promise<void> {
    await this.main
      .getByRole("link", { name: BACK_TO_LIST, exact: true })
      .click();
  }
}
