import { expect, type Locator, type Page } from "@playwright/test";

import { escapedPattern, HYDRATION_RETRY_TIMEOUT_MS } from "./locator-text";

export type PublishedPlanReading = {
  week: string;
  published: string | RegExp;
  ends: string | RegExp;
};

export type ShownDay = {
  weekday: string;
  session: string;
  date?: RegExp;
};

const WEEKDAY_NAMES: Record<string, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export class CoachProgramPage {
  constructor(private readonly page: Page) {}

  private get plan(): Locator {
    return this.page.getByRole("region", { name: "Plan", exact: true });
  }

  private get versions(): Locator {
    return this.page.getByRole("region", { name: "Versions", exact: true });
  }

  private weekHeading(week: number, weeks: number): Locator {
    return this.page.getByRole("heading", {
      name: `Week ${week} of ${weeks}`,
      exact: true,
    });
  }

  private get dayTabs(): Locator {
    return this.page.getByRole("tab");
  }

  private get exerciseDetail(): Locator {
    return this.page.getByRole("dialog");
  }

  private get libraryLinkInDetail(): Locator {
    return this.exerciseDetail.getByRole("link", {
      name: "Edit in exercise library",
    });
  }

  private exerciseName(exercise: string): Locator {
    return this.page.getByRole("button", { name: exercise, exact: true });
  }

  addressPath(): string {
    const { pathname, search } = new URL(this.page.url());

    return `${pathname}${search}`;
  }

  async expectAddressHolds(choice: {
    week: number;
    day: string;
  }): Promise<void> {
    await expect
      .poll(() => {
        const { searchParams } = new URL(this.page.url());

        return {
          week: searchParams.get("week"),
          day: searchParams.get("day"),
        };
      })
      .toEqual({ week: String(choice.week), day: choice.day });
  }

  async expectWeekShown(week: number, weeks: number): Promise<void> {
    await expect(this.weekHeading(week, weeks)).toBeVisible();
  }

  async expectWeekFocused(week: number, weeks: number): Promise<void> {
    await expect(this.weekHeading(week, weeks)).toBeFocused();
  }

  async chooseNextWeek(next: number, weeks: number): Promise<void> {
    const button = this.page.getByRole("button", { name: "Next week" });

    await expect(async () => {
      await button.click();
      await expect(this.weekHeading(next, weeks)).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async pressNextWeekWithKeyboard(): Promise<void> {
    const button = this.page.getByRole("button", { name: "Next week" });

    await button.focus();
    await this.page.keyboard.press("Enter");
  }

  async expectNoErrorPage(): Promise<void> {
    await expect(
      this.page.getByRole("heading", {
        name: "Something went wrong",
        exact: true,
      }),
    ).toHaveCount(0);
  }

  async chooseWeekFromTimeline(week: number, weeks: number): Promise<void> {
    const cell = this.page
      .getByRole("toolbar", { name: "Plan weeks" })
      .getByRole("button", {
        name: new RegExp(
          `^Show in the week card: ${escapedPattern(`Week ${week} of ${weeks}`)},`,
        ),
      });

    await expect(async () => {
      await cell.click();
      await expect(this.weekHeading(week, weeks)).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async chooseLastTrainingDay(): Promise<ShownDay> {
    const tab = this.page.getByRole("tab", { disabled: false }).last();
    const spoken = /- tab "([^"]+)"/.exec(await tab.ariaSnapshot())?.[1] ?? "";
    const [, weekdayName, , session] =
      /^(\w+) (\d+ \w+), ([^,]+)/.exec(spoken) ?? [];
    const weekday = Object.entries(WEEKDAY_NAMES).find(
      ([, name]) => name === weekdayName,
    )?.[0];
    if (!weekday || !session) {
      throw new Error(`No training day could be read from "${spoken}"`);
    }
    await expect(async () => {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true", {
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();

    return { weekday, session };
  }

  async expectDayShown(day: ShownDay): Promise<void> {
    const date = day.date?.source ?? "\\d+ \\w+";

    await expect(
      this.page.getByRole("tab", { selected: true }),
    ).toHaveAccessibleName(
      new RegExp(
        `^${WEEKDAY_NAMES[day.weekday]} (?:${date}), ${escapedPattern(day.session)}`,
      ),
    );
    await expect(
      this.page.getByRole("heading", { name: day.session, exact: true }),
    ).toBeVisible();
  }

  async openDay(weekday: string): Promise<void> {
    const tab = this.page.getByRole("tab", {
      name: new RegExp(`^${weekday} `),
    });

    await expect(async () => {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true", {
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async expectIntervalsSegmentShown(intervals: {
    rounds: number;
    exercises: readonly string[];
  }): Promise<void> {
    const table = this.page.getByRole("table", {
      name: /^Segment \d+, Intervals$/,
    });

    await expect(table).toContainText(`${intervals.rounds} rounds`);
    for (const exercise of intervals.exercises) {
      await expect(table).toContainText(exercise);
    }
  }

  async openExerciseDetail(exercise: string): Promise<void> {
    await this.exerciseName(exercise).click();
    await this.expectExerciseDetailOpen(exercise);
  }

  async expectExerciseDetailOpen(exercise: string): Promise<void> {
    await expect(
      this.exerciseDetail.getByRole("heading", { name: exercise }),
    ).toBeVisible();
  }

  async closeExerciseDetail(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.exerciseDetail).toHaveCount(0);
  }

  async libraryIdOfOpenExercise(): Promise<string> {
    const href = await this.libraryLinkInDetail.getAttribute("href");
    const exerciseId = /\/exercises\/([^/?#]+)$/.exec(href ?? "")?.[1];

    if (!exerciseId) {
      throw new Error(`The detail's library link "${href}" names no exercise`);
    }

    return exerciseId;
  }

  async expectExerciseArchived(exercise: string): Promise<void> {
    await expect(this.exerciseName(exercise)).toHaveAccessibleDescription(
      /^archived, /,
    );
    await expect(
      this.page.getByRole("heading", {
        name: `${exercise} archived`,
        exact: true,
      }),
    ).toBeVisible();
  }

  async expectExerciseNotArchived(exercise: string): Promise<void> {
    await expect(this.exerciseName(exercise)).not.toHaveAccessibleDescription(
      /archived/,
    );
    await expect(
      this.page.getByRole("heading", { name: exercise, exact: true }),
    ).toBeVisible();
  }

  async expectLibraryLinkInDetail(): Promise<void> {
    await expect(this.libraryLinkInDetail).toBeVisible();
  }

  async expectNoLibraryLinkInDetail(): Promise<void> {
    await expect(this.libraryLinkInDetail).toHaveCount(0);
  }

  async editInExerciseLibrary(): Promise<void> {
    await this.libraryLinkInDetail.click();
    await expect(this.page).toHaveURL(/\/exercises\/[^/]+$/);
  }

  async openWeekFromProgramCard(week: number, weeks: number): Promise<void> {
    const link = this.page.getByRole("link", {
      name: new RegExp(
        `^Open in the program: ${escapedPattern(`Week ${week} of ${weeks}`)},`,
      ),
    });

    await expect(async () => {
      await link.click();
      await expect(this.page).toHaveURL(new RegExp(`[?&]week=${week}(?:&|$)`), {
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async expectOpenFor(clientId: string): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/coach/clients/${clientId}/program(?:\\?.*)?$`),
    );
    await expect(
      this.page.getByRole("heading", { name: "Program", exact: true }),
    ).toBeVisible();
  }

  async expectPublishedToast(version: number): Promise<void> {
    await expect(
      this.page.getByText(`Version ${version} published`, { exact: true }),
    ).toBeVisible();
  }

  async expectPublished({
    week,
    published,
    ends,
  }: PublishedPlanReading): Promise<void> {
    await expect(this.plan.getByText(week, { exact: true })).toBeVisible();
    await expect(this.plan.getByText(ends)).toBeVisible();
    await expect(
      this.page.getByText(textMatching("Version 1 · published ", published)),
    ).toBeVisible();
  }

  async expectVersionListed(version: number): Promise<void> {
    const listed = this.versions
      .getByRole("listitem")
      .filter({ hasText: `Version ${version}` });

    await expect(listed).toHaveCount(1);
    await expect(listed).toContainText("Published");
  }
}

function textMatching(prefix: string, day: string | RegExp): RegExp {
  const source = typeof day === "string" ? escapedPattern(day) : day.source;

  return new RegExp(`^${escapedPattern(prefix)}(?:${source})$`);
}
