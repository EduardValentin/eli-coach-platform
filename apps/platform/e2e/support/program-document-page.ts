import { expect, type Locator, type Page } from "@playwright/test";

import { escapedPattern } from "./locator-text";
import { WEEKDAYS } from "./session-library";

const PRINT_ACTION = "Print or save as PDF";
const PHONE_LOG_LINE = /^Your log prints with the PDF/;
const LOG_HEAD = /^Your log · /;
const SAME_SETS_LINE = /^Same sets as /;
const COVER_LINE = /· Version \d+ · published /;
const DAY_PAGE_NAME = new RegExp(`^(?:${Object.values(WEEKDAYS).join("|")}) `);

export class ProgramDocumentPage {
  constructor(private readonly page: Page) {}

  private get document(): Locator {
    return this.page.getByRole("main");
  }

  private get cover(): Locator {
    return this.document.getByText(COVER_LINE);
  }

  private get printAction(): Locator {
    return this.page.getByRole("button", { name: PRINT_ACTION, exact: true });
  }

  private wayBack(label: string): Locator {
    return this.page.getByRole("link", { name: label, exact: true });
  }

  private dayPagesOf(session: string): Locator {
    return this.document.getByRole("article", {
      name: new RegExp(`${DAY_PAGE_NAME.source}.* ${escapedPattern(session)}$`),
    });
  }

  /** The first of the session's days whose sets repeat an earlier week's. */
  private repeatedDayOf(session: string): Locator {
    return this.dayPagesOf(session)
      .filter({ has: this.page.getByText(SAME_SETS_LINE) })
      .first();
  }

  private setsTableIn(day: Locator, session: string): Locator {
    return day.getByRole("table", {
      name: `${session}: sets and your log`,
      exact: true,
    });
  }

  async expectOpenAt(path: string): Promise<void> {
    await expect(this.page).toHaveURL((url) => url.pathname === path);
    await expect(this.printAction).toBeVisible();
  }

  async expectText(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text)).toBeVisible();
  }

  async expectBoldWord(text: string, word: string): Promise<void> {
    await expect(
      this.page.getByRole("main").getByText(text).getByRole("strong"),
    ).toHaveText(word);
  }

  async expectSameDatesIn(timeZone: string): Promise<void> {
    await expect(this.cover).toBeVisible();
    const reading = await this.document.innerText();
    const session = await this.page.context().newCDPSession(this.page);

    try {
      await session.send("Emulation.setTimezoneOverride", {
        timezoneId: timeZone,
      });
      await this.page.reload();
      await expect(this.cover).toBeVisible();
      await expect.poll(() => this.document.innerText()).toBe(reading);
    } finally {
      await session.send("Emulation.setTimezoneOverride", { timezoneId: "" });
      await session.detach();
    }

    await this.page.reload();
    await expect(this.cover).toBeVisible();
  }

  async expectCoverNames(version: number): Promise<void> {
    await expect(
      this.document.getByText(
        new RegExp(`· ${escapedPattern(`Version ${version}`)} · published `),
      ),
    ).toBeVisible();
  }

  async goBackBy(label: string): Promise<void> {
    await this.wayBack(label).click();
  }

  async expectPrintHidesPageControls(wayBack: string): Promise<void> {
    await expect(this.printAction).toBeHidden();
    await expect(this.wayBack(wayBack)).toBeHidden();
    await expect(this.page.getByText(PHONE_LOG_LINE)).toBeHidden();
  }

  async expectRepeatedDayPointsBack(session: string): Promise<void> {
    const day = this.repeatedDayOf(session);

    await expect(day.getByText(SAME_SETS_LINE)).toBeVisible();
    await expect(this.setsTableIn(day, session)).toBeHidden();
  }

  async expectRepeatedDayPrintsItsSets(session: string): Promise<void> {
    const day = this.repeatedDayOf(session);
    const table = this.setsTableIn(day, session);

    await expect(table).toBeVisible();
    await expect(table.getByText(LOG_HEAD)).toBeVisible();
    await expect(day.getByText(SAME_SETS_LINE)).toBeHidden();
  }

  async expectEveryDayPageStartsAPrintedPage(): Promise<void> {
    const breaks = await this.document
      .getByRole("article", { name: DAY_PAGE_NAME })
      .evaluateAll((dayPages) =>
        dayPages.map((dayPage) => getComputedStyle(dayPage).breakBefore),
      );

    expect(breaks.length).toBeGreaterThan(0);
    expect(breaks).toEqual(breaks.map(() => "page"));
  }

  async exerciseLinkAddress(exercise: string): Promise<string> {
    const href = await this.document
      .getByRole("link", { name: exercise, exact: true })
      .first()
      .getAttribute("href");

    if (!href) {
      throw new Error(`The document's ${exercise} link has no address`);
    }

    return href;
  }

  /** The linked stylesheet that holds the document's `@page` rules. */
  async printStylesheetAddress(): Promise<string> {
    let printing: (string | null)[] = [];

    await expect
      .poll(async () => {
        ({ printing } = await this.page.evaluate(stylesheetsOnPage));

        return printing;
      })
      .toEqual([expect.any(String)]);

    const [address] = printing;

    if (!address) {
      throw new Error("The document's print stylesheet has no address");
    }

    return address;
  }

  async expectNoPrintStylesheet(address: string): Promise<void> {
    await expect
      .poll(async () => {
        const { linked, printing } =
          await this.page.evaluate(stylesheetsOnPage);

        return { linked: linked.includes(address), printing };
      })
      .toEqual({ linked: false, printing: [] });
  }
}

/** Runs in the page: the linked stylesheets' addresses, and the address of each stylesheet holding an `@page` rule (null for a style element). */
function stylesheetsOnPage(): {
  linked: string[];
  printing: (string | null)[];
} {
  const holdsPageRule = (rules: CSSRuleList): boolean =>
    Array.from(rules).some(
      (rule) =>
        rule instanceof CSSPageRule ||
        (rule instanceof CSSGroupingRule && holdsPageRule(rule.cssRules)),
    );
  const readableRules = (sheet: CSSStyleSheet): CSSRuleList | null => {
    try {
      return sheet.cssRules;
    } catch {
      return null;
    }
  };

  return {
    linked: Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
      (link) => link.href,
    ),
    printing: Array.from(document.styleSheets)
      .filter((sheet) => {
        const rules = readableRules(sheet);

        return rules !== null && holdsPageRule(rules);
      })
      .map((sheet) => sheet.href),
  };
}
