import { expect, type Locator, type Page } from "@playwright/test";

import { programPagePath } from "~/bounded-contexts/programs/training-programs/public/paths";

import { clickUntil, escapedPattern, expandIfCollapsed } from "./locator-text";
import { ProgramNutritionView } from "./program-nutrition-view";
import { WEEKDAYS, type Weekday } from "./session-library";
import { expectNoShownSetWeight, expectShownSetWeight } from "./shown-day-sets";

export type PublishedPlanReading = {
  week: string;
  published: string | RegExp;
  ends: string | RegExp;
};

export type ListedVersion = { version: number; status: string };

export type ShownDay = {
  weekday: Weekday;
  session: string;
  date?: RegExp;
};

export class CoachProgramPage {
  readonly nutrition: ProgramNutritionView;

  constructor(private readonly page: Page) {
    this.nutrition = new ProgramNutritionView(page);
  }

  private get plan(): Locator {
    return this.page.getByRole("region", { name: "Plan", exact: true });
  }

  private get versions(): Locator {
    return this.page.getByRole("region", { name: "Versions", exact: true });
  }

  private async openVersions(): Promise<void> {
    await expandIfCollapsed(
      this.versions.getByRole("button", { name: "Versions", exact: true }),
    );
  }

  private versionRow(version: number): Locator {
    return this.versions.getByRole("listitem").filter({
      has: this.page.getByText(`Version ${version}`, { exact: true }),
    });
  }

  private get buildProgramLink(): Locator {
    return this.page.getByRole("link", { name: "Build program", exact: true });
  }

  private get newVersionButton(): Locator {
    return this.page.getByRole("button", { name: "New version", exact: true });
  }

  private get nextWeekButton(): Locator {
    return this.page.getByRole("button", { name: "Next week" });
  }

  private weekHeading(week: number, weeks: number): Locator {
    return this.page.getByRole("heading", {
      name: `Plan week ${week} of ${weeks}`,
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
    await clickUntil(this.nextWeekButton, (within) =>
      expect(this.weekHeading(next, weeks)).toBeVisible(within),
    );
  }

  async pressNextWeekWithKeyboard(): Promise<void> {
    const button = this.nextWeekButton;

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

    await clickUntil(cell, (within) =>
      expect(this.weekHeading(week, weeks)).toBeVisible(within),
    );
  }

  async chooseDay(day: ShownDay): Promise<void> {
    const tab = this.page.getByRole("tab", {
      name: new RegExp(
        `^${WEEKDAYS[day.weekday]} \\d+ \\w+, ${escapedPattern(day.session)}`,
      ),
    });

    await clickUntil(tab, (within) =>
      expect(tab).toHaveAttribute("aria-selected", "true", within),
    );
  }

  async expectDayShown(day: ShownDay): Promise<void> {
    const date = day.date?.source ?? "\\d+ \\w+";

    await expect(
      this.page.getByRole("tab", { selected: true }),
    ).toHaveAccessibleName(
      new RegExp(
        `^${WEEKDAYS[day.weekday]} (?:${date}), ${escapedPattern(day.session)}`,
      ),
    );
    await expect(
      this.page.getByRole("heading", { name: day.session, exact: true }),
    ).toBeVisible();
  }

  async expectSetWeight(set: number, weight: string): Promise<void> {
    await expectShownSetWeight(this.page, set, weight);
  }

  async expectNoSetWeight(weight: string): Promise<void> {
    await expectNoShownSetWeight(this.page, weight);
  }

  async openDay(weekday: Weekday): Promise<void> {
    const tab = this.page.getByRole("tab", {
      name: new RegExp(`^${WEEKDAYS[weekday]} `),
    });

    await clickUntil(tab, (within) =>
      expect(tab).toHaveAttribute("aria-selected", "true", within),
    );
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

    await clickUntil(link, (within) =>
      expect(this.page).toHaveURL(
        new RegExp(`[?&]week=${week}(?:&|$)`),
        within,
      ),
    );
  }

  async open(clientId: string): Promise<void> {
    await this.page.goto(programPagePath(clientId));
    await this.expectOpenFor(clientId);
  }

  async expectOpenFor(clientId: string): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/coach/clients/${clientId}/program(?:\\?.*)?$`),
    );
    await expect(
      this.page.getByRole("heading", { name: "Program", exact: true }),
    ).toBeVisible();
  }

  async expectNoProgramYet(): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Program", exact: true }),
    ).toBeVisible();
    await expect(this.page.getByText("No program yet")).toBeVisible();
    await expect(this.buildProgramLink).toBeVisible();
  }

  async buildProgram(): Promise<void> {
    await this.buildProgramLink.click();
  }

  async openDocument(): Promise<void> {
    await this.page
      .getByRole("link", { name: "Open document", exact: true })
      .click();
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

  // The button turns to "Starting…" once the request is under way.
  async startNewVersion(): Promise<void> {
    await clickUntil(this.newVersionButton, (within) =>
      expect(this.newVersionButton).toHaveCount(0, within),
    );
  }

  async expectNewVersionOffered(): Promise<void> {
    await expect(this.newVersionButton).toBeVisible();
  }

  async expectCurrentVersion(version: number): Promise<void> {
    await expect(
      this.page.getByText(new RegExp(`^Version ${version} · published `)),
    ).toBeVisible();
  }

  /** Newest first, as the list reads. */
  async expectVersions(listed: readonly ListedVersion[]): Promise<void> {
    await this.openVersions();
    const rows = this.versions.getByRole("listitem");

    await expect(rows).toHaveCount(listed.length);
    for (const [index, { version, status }] of listed.entries()) {
      await expect(rows.nth(index)).toContainText(`Version ${version}`);
      await expect(rows.nth(index)).toContainText(status);
    }
  }

  async expectVersionNote(version: number, text: string): Promise<void> {
    await this.openVersions();
    await expect(this.versionRow(version).getByText(text)).toBeVisible();
  }

  async expectNoWhatChangedNotice(): Promise<void> {
    await expect(
      this.page.getByRole("status").filter({ hasText: "What changed:" }),
    ).toHaveCount(0);
    await expect(
      this.page.getByText("What changed:", { exact: true }),
    ).toHaveCount(0);
  }

  async expectVersionListed(version: number): Promise<void> {
    await this.openVersions();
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
