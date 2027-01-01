import {
  expect,
  type Locator,
  type Page,
  type Response,
} from "@playwright/test";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { DisabledAction } from "./disabled-action";
import { tabTo } from "./keyboard";
import { clickUntil, escapedPattern, expandIfCollapsed } from "./locator-text";
import { ProgramNutritionView } from "./program-nutrition-view";
import { WEEKDAYS, type Weekday } from "./session-library";
import { expectNoShownSetWeight, expectShownSetWeight } from "./shown-day-sets";

const OWN_EXERCISE_VIDEOS = "/api/client/program/exercises/";
const SERVED = [200, 206];
const HAVE_CURRENT_DATA = 2;
const CHECK_IN_FORM = "Check-in form";
const SENT_FORMS = /^Your forms\s*: sent check-in forms$/;

export class ClientProgramPage {
  readonly nutrition: ProgramNutritionView;

  private videoAnswer: Promise<Response> | null = null;

  constructor(private readonly page: Page) {
    this.nutrition = new ProgramNutritionView(page);
  }

  private get exerciseDetail(): Locator {
    return this.page.getByRole("dialog");
  }

  private videoOf(exercise: string): Locator {
    return this.page.getByLabel(`${exercise} video`, { exact: true });
  }

  async open(): Promise<void> {
    await this.page.goto(CLIENT_PROGRAM_PATH);
    await this.expectOpen();
  }

  private get programHeading(): Locator {
    return this.page.getByRole("heading", { name: "Program", exact: true });
  }

  private get checkInFormLink(): Locator {
    return this.page
      .getByRole("main")
      .getByRole("link", { name: /^Check-in form(\s+Due)?$/ });
  }

  async expectCheckInFormDue(): Promise<void> {
    await expect(this.checkInFormLink).toHaveAccessibleName(
      `${CHECK_IN_FORM} Due`,
    );
  }

  async expectCheckInFormNotDue(): Promise<void> {
    await expect(this.checkInFormLink).toHaveAccessibleName(CHECK_IN_FORM);
  }

  async openCheckInFormByKeyboard(): Promise<void> {
    await tabTo(this.page, this.checkInFormLink);
    await this.page.keyboard.press("Enter");
  }

  async openSentFormsByKeyboard(): Promise<void> {
    const link = this.page
      .getByRole("main")
      .getByRole("link", { name: SENT_FORMS });

    await tabTo(this.page, link);
    await this.page.keyboard.press("Enter");
  }

  /** The control that opens the form, switched off while her turn's form is sent. */
  sentCheckInFormAction(reason: string, opens: Locator): DisabledAction {
    return new DisabledAction(this.page, {
      button: this.page
        .getByRole("main")
        .getByRole("button", { name: CHECK_IN_FORM, exact: true }),
      opens,
      reason,
    });
  }

  async expectCheckInFormControlBesideTitle(): Promise<void> {
    const [title, control] = await Promise.all([
      this.programHeading.boundingBox(),
      this.checkInFormLink.boundingBox(),
    ]);
    if (!title || !control) {
      throw new Error(
        "The Program title or its check-in form control is not laid out.",
      );
    }
    const controlMiddle = control.y + control.height / 2;

    expect({
      onTitleRow:
        controlMiddle >= title.y && controlMiddle <= title.y + title.height,
      afterTitle: control.x >= title.x + title.width,
    }).toEqual({ onTitleRow: true, afterTitle: true });
  }

  async openDocument(): Promise<void> {
    await this.page.getByRole("link", { name: /^PDF\b/ }).click();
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

  /** Newest first, as the list reads. */
  async expectVersionsListed(versions: readonly number[]): Promise<void> {
    await this.openVersions();
    await expect(this.versions.getByRole("listitem")).toContainText(
      versions.map((version) => `Version ${version}`),
    );
  }

  async expectVersionNote(version: number, text: string): Promise<void> {
    await this.openVersions();
    await expect(this.versionRow(version).getByText(text)).toBeVisible();
  }

  private get whatChangedNotice(): Locator {
    return this.page.getByRole("status").filter({ hasText: "What changed:" });
  }

  async expectWhatChanged(text: string): Promise<void> {
    await expect(this.whatChangedNotice).toContainText(`What changed: ${text}`);
  }

  /** The notice and its text stay within the viewport and its own box, so no word pushes past it. */
  async expectWhatChangedFits(): Promise<void> {
    await expect
      .poll(() =>
        this.whatChangedNotice.evaluate((notice) => {
          const box = notice.getBoundingClientRect();
          const widest = Math.max(
            ...[...notice.querySelectorAll("p")].map(
              (line) => line.getBoundingClientRect().right,
            ),
          );

          return {
            insideViewport: box.left >= 0 && box.right <= window.innerWidth,
            textInsideNotice: widest <= box.right,
            noOverflow: notice.scrollWidth <= notice.clientWidth,
          };
        }),
      )
      .toEqual({
        insideViewport: true,
        textInsideNotice: true,
        noOverflow: true,
      });
  }

  /** A version's note stays within its row. */
  async expectVersionNoteFits(version: number): Promise<void> {
    await this.openVersions();
    const row = this.versionRow(version);

    await expect
      .poll(() =>
        row.evaluate((item) => {
          const box = item.getBoundingClientRect();
          const widest = Math.max(
            ...[...item.querySelectorAll("p")].map(
              (line) => line.getBoundingClientRect().right,
            ),
          );

          return widest <= box.right && item.scrollWidth <= item.clientWidth;
        }),
      )
      .toBe(true);
  }

  async expectNoWhatChanged(): Promise<void> {
    await expect(this.whatChangedNotice).toHaveCount(0);
  }

  async dismissWhatChangedByKeyboard(): Promise<void> {
    const dismiss = this.whatChangedNotice.getByRole("button", {
      name: "Dismiss",
      exact: true,
    });

    const stored = this.page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        /\/what-changed-dismissal(?:\.data)?$/.test(
          new URL(response.url()).pathname,
        ),
    );

    await dismiss.focus();
    await this.page.keyboard.press("Enter");
    expect((await stored).ok()).toBe(true);
  }

  async expectProgramHeadingFocused(): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "Program", exact: true }),
    ).toBeFocused();
  }

  async expectText(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text)).toBeVisible();
  }

  async expectBoldWord(text: string, word: string): Promise<void> {
    await expect(
      this.page.getByRole("main").getByText(text).getByRole("strong"),
    ).toHaveText(word);
  }

  async expectWarmUpGuide(text: string, boldWord: string): Promise<void> {
    await this.page
      .getByRole("main")
      .getByRole("button", { name: "How to warm up" })
      .first()
      .click();

    const guide = this.page.getByRole("main").getByText(text);

    await expect(guide).toBeVisible();
    await expect(guide.getByRole("strong")).toHaveText(boldWord);
  }

  async expectOpen(): Promise<void> {
    await expect(this.page).toHaveURL(
      (url) => url.pathname === CLIENT_PROGRAM_PATH,
    );
    await expect(this.programHeading).toBeVisible();
  }

  private weekCard(week: number, weeks: number): Locator {
    return this.page.getByRole("region", {
      name: `Plan week ${week} of ${weeks}`,
      exact: true,
    });
  }

  async expectWeekCard(week: number, weeks: number): Promise<void> {
    await expect(this.weekCard(week, weeks)).toBeVisible();
  }

  /** `day` as the tab names it, such as "Monday 21 December". */
  async expectToday(day: string, session: string): Promise<void> {
    await expect(
      this.page.getByRole("tab", {
        name: `${day}, ${session}, today`,
        exact: true,
      }),
    ).toBeVisible();
  }

  /** No day, week note or summary line speaks of a check-in form day. */
  async expectNoCheckInFormDay(): Promise<void> {
    const main = this.page.getByRole("main");

    await expect(
      main.getByRole("tab", { name: /check-in form day/i }),
    ).toHaveCount(0);
    await expect(main).not.toContainText(
      /check-in form day|next check-in form|send your form/i,
    );
  }

  async chooseNextWeek(next: number, weeks: number): Promise<void> {
    await clickUntil(
      this.page.getByRole("button", { name: "Next week" }),
      (within) => expect(this.weekCard(next, weeks)).toBeVisible(within),
    );
  }

  async chooseDay(day: { weekday: Weekday; session: string }): Promise<void> {
    const tab = this.page.getByRole("tab", {
      name: new RegExp(
        `^${WEEKDAYS[day.weekday]} \\d+ \\w+, ${escapedPattern(day.session)}`,
      ),
    });

    await clickUntil(tab, (within) =>
      expect(tab).toHaveAttribute("aria-selected", "true", within),
    );
  }

  /** `date` as the tab names it, such as "Monday 21 December". */
  async chooseDate(date: string): Promise<void> {
    const tab = this.page.getByRole("tab", { name: new RegExp(`^${date}, `) });

    await clickUntil(tab, (within) =>
      expect(tab).toHaveAttribute("aria-selected", "true", within),
    );
  }

  async expectDayChosen(weekday: Weekday): Promise<void> {
    await expect(
      this.page.getByRole("tab", {
        name: new RegExp(`^${WEEKDAYS[weekday]} `),
      }),
    ).toHaveAttribute("aria-selected", "true");
  }

  async chooseRestDay(weekday: Weekday): Promise<void> {
    await this.chooseDay({ weekday, session: "Rest" });
    await this.expectRestDayShown();
  }

  async expectRestDayShown(): Promise<void> {
    await expect(
      this.page
        .getByRole("tabpanel")
        .getByRole("heading", { name: "Rest", exact: true }),
    ).toBeVisible();
  }

  private restName(weekday: Weekday): Locator {
    return this.page
      .getByRole("tab", { name: new RegExp(`^${WEEKDAYS[weekday]} `) })
      .getByText("Rest", { exact: true });
  }

  async expectStripNamesDay(weekday: Weekday): Promise<void> {
    await expect(this.restName(weekday)).toBeVisible();
  }

  async expectStripNamesNoDay(weekday: Weekday): Promise<void> {
    await expect(this.restName(weekday)).toBeHidden();
  }

  async expectSetWeight(set: number, weight: string): Promise<void> {
    await expectShownSetWeight(this.page, set, weight);
  }

  async expectNoSetWeight(weight: string): Promise<void> {
    await expectNoShownSetWeight(this.page, weight);
  }

  private awaitVideoAnswer(): void {
    this.videoAnswer = this.page.waitForResponse((response) =>
      new URL(response.url()).pathname.startsWith(OWN_EXERCISE_VIDEOS),
    );
  }

  async openExercisePage(path: string, exercise: string): Promise<void> {
    this.awaitVideoAnswer();
    await this.page.goto(path);
    await expect(
      this.page.getByRole("heading", { name: exercise, exact: true }),
    ).toBeVisible();
  }

  async openExerciseDetail(exercise: string): Promise<void> {
    this.awaitVideoAnswer();
    await this.page
      .getByRole("button", { name: exercise, exact: true })
      .click();
    await expect(
      this.exerciseDetail.getByRole("heading", { name: exercise }),
    ).toBeVisible();
  }

  async closeExerciseDetail(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.exerciseDetail).toHaveCount(0);
  }

  async expectVideoPlays(exercise: string): Promise<void> {
    const video = this.videoOf(exercise);

    await video.evaluate((element: HTMLVideoElement) => {
      element.muted = true;

      return element.play();
    });
    await expect
      .poll(() =>
        video.evaluate((element: HTMLVideoElement) => element.readyState),
      )
      .toBeGreaterThanOrEqual(HAVE_CURRENT_DATA);
    expect(SERVED).toContain((await this.videoAnswer)?.status());
  }
}
