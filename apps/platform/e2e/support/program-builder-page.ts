import { expect, type Locator, type Page, type Route } from "@playwright/test";

import { tabTo } from "./keyboard";
import {
  actUntil,
  clickUntil,
  escapedPattern,
  HYDRATION_RETRY_TIMEOUT_MS,
} from "./locator-text";
import { LibraryPanel } from "./library-panel";
import { dragBetween } from "./pointer-drag";

export type PlanRow = { type: string; weeks: string };

const ANY_REQUEST = "**/*";
const OVERVIEW = "Overview";
const LATEST_CHECK_IN_FORM = "Latest check-in form";
// Where the caret goes to add a new last paragraph; the browser reads the host's key for it.
const END_OF_TEXT =
  process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End";

/** The field's accessible name where it differs from the text's own name: the note is labelled by its caption, and an unwritten optional text says so. */
const FIELD_NAMES: Record<string, { empty: string; open: string }> = {
  "Focus until the next check-in": {
    empty: "Focus until the next check-in (optional)",
    open: "Focus until the next check-in",
  },
  "Note from Eli": {
    empty: "A note from Eli (optional)",
    open: "A note from Eli",
  },
};
const BOLD_MARKS = /(\*\*[^*]+\*\*)/;
const BOLD_SHORTCUT = "ControlOrMeta+B";

const SAVE_REQUEST = /\/api\/coach\/clients\/[^/]+\/program\/draft$/;

export type PublishLabel = "Publish" | "Publish anyway";

export class ProgramBuilderPage {
  private readonly libraryPanel: LibraryPanel;

  constructor(private readonly page: Page) {
    this.libraryPanel = new LibraryPanel(page);
  }

  private get sectionList(): Locator {
    return this.page.getByRole("navigation", { name: "Program sections" });
  }

  private get draftLine(): Locator {
    return this.page.getByText(/ · v\d+ draft/);
  }

  private get blockRows(): Locator {
    return this.page
      .getByRole("main")
      .getByRole("list", { name: "Blocks", exact: true })
      .locator(":scope > li");
  }

  private get week(): Locator {
    return this.page.getByRole("region", { name: "Week", exact: true });
  }

  private select(name: string): Locator {
    return this.page.getByRole("combobox", { name, exact: true });
  }

  private placeHeading(place: string): Locator {
    return this.page.getByRole("heading", { name: place, exact: true });
  }

  private dayCard(weekday: string): Locator {
    return this.week.getByRole("listitem").filter({
      has: this.page.getByRole("heading", { name: weekday, exact: true }),
    });
  }

  async open(clientId: string): Promise<void> {
    await this.page.goto(`/coach/clients/${clientId}/program/draft`);
  }

  async expectOpenFor(fullName: string, clientId: string): Promise<void> {
    await expect(this.page).toHaveURL(
      new RegExp(`/coach/clients/${clientId}/program/draft(#.*)?$`),
    );
    await expect(this.placeHeading(OVERVIEW)).toBeVisible();
    await expect(this.draftLine).toHaveText(
      new RegExp(`^${escapedPattern(fullName)} · v1 draft`),
    );
  }

  async expectNoProgramYet(clientId: string): Promise<void> {
    await expect(
      this.page.getByRole("heading", { name: "No program yet" }),
    ).toBeVisible();
    await expect(
      this.page.getByRole("link", { name: "Set up program" }),
    ).toHaveAttribute("href", `/coach/clients/${clientId}/program/new`);
  }

  async expectPlan(rows: readonly PlanRow[]): Promise<void> {
    await expect(this.blockRows).toHaveCount(rows.length);

    for (const [index, row] of rows.entries()) {
      const position = index + 1;
      await expect(this.select(`Type of block ${position}`)).toHaveText(
        row.type,
      );
      await expect(
        this.page.getByRole("spinbutton", {
          name: `Weeks of block ${position}`,
        }),
      ).toHaveValue(row.weeks);
    }
  }

  async moveBlockUpByKeyboard(type: string): Promise<void> {
    const handle = this.page.getByRole("button", {
      name: `Reorder ${type} block`,
    });

    await expect(async () => {
      await handle.focus();
      await this.page.keyboard.press("ArrowUp");
      await expect(this.page.getByRole("status")).toContainText(
        `${type} block moved`,
        { timeout: HYDRATION_RETRY_TIMEOUT_MS },
      );
    }).toPass();
    await expect(handle).toBeFocused();
  }

  async expectAnnounced(message: string | RegExp): Promise<void> {
    await expect(this.page.getByRole("status")).toHaveText(message);
  }

  async addProposedBlock(): Promise<void> {
    await expect(async () => {
      await this.sectionList.getByRole("button", { name: "Add block" }).click();
      await expect(
        this.page.getByRole("dialog", { name: "Add a block" }),
      ).toBeVisible({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
    }).toPass();
    await this.page
      .getByRole("dialog", { name: "Add a block" })
      .getByRole("button", { name: "Add block" })
      .click();
  }

  async openBlockFromSections(position: number, type: string): Promise<void> {
    await this.sectionList
      .getByRole("button", {
        name: new RegExp(`^${position}\\s?${escapedPattern(type)}`),
      })
      .click();
    await this.expectOnBlock(position, type);
  }

  // Holds every script until the returned hydrate() runs, so the page stays
  // exactly as the server rendered it for as long as the journey looks.
  async reloadHoldingHydration(): Promise<() => Promise<void>> {
    const { released, release } = this.releaseGate();
    const holdScripts = async (route: Route) => {
      if (route.request().resourceType() === "script") await released;
      await route.fallback();
    };
    await this.page.route(ANY_REQUEST, holdScripts);
    await this.page.reload({ waitUntil: "commit" });
    await this.page.waitForFunction(() => document.readyState !== "loading");

    return async () => {
      release();
      await this.page.unroute(ANY_REQUEST, holdScripts);
    };
  }

  async expectNoOverviewShown(): Promise<void> {
    await expect(this.placeHeading(OVERVIEW)).toBeHidden();
  }

  async openOverview(): Promise<void> {
    await this.page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("button", { name: OVERVIEW })
      .click();
    await expect(this.placeHeading(OVERVIEW)).toBeVisible();
  }

  // A block opens with the exercise library beside it from 80em, which leaves
  // the week too narrow for its seven-day row.
  async closeExerciseLibrary(): Promise<void> {
    await this.page
      .getByRole("button", { name: "Exercise library", pressed: true })
      .click();
  }

  async expectOnBlock(position: number, type: string): Promise<void> {
    await expect(
      this.placeHeading(`Block ${position} · ${type}`),
    ).toBeVisible();
  }

  async expectBlockEndedInSections(
    position: number,
    type: string,
  ): Promise<void> {
    await expect(
      this.sectionList.getByRole("button", {
        name: new RegExp(
          `^${position}\\s?${escapedPattern(type)}\\s?ended \\d{1,2} \\w+`,
        ),
      }),
    ).toBeVisible();
  }

  /** An ended block says why and is read, not edited. */
  async expectEndedBlockReadOnly(firstName: string): Promise<void> {
    const main = this.page.getByRole("main");

    await expect(
      main.getByText(
        new RegExp(
          `^This block ended .+\\. ${escapedPattern(firstName)} has trained it, so it can’t be changed\\.$`,
        ),
      ),
    ).toBeVisible();
    await expect(
      main.getByRole("heading", { name: /^Week \d+ of \d+$/ }),
    ).toBeVisible();
    await expect(
      main.getByRole("button", { name: "Previous week" }),
    ).toBeVisible();
    await expect(main.getByRole("spinbutton", { name: /^Weeks/ })).toHaveCount(
      0,
    );
    await expect(
      main.getByRole("button", { name: /^Details\s*for / }),
    ).toHaveCount(0);
  }

  async chooseOption(field: string, option: string): Promise<void> {
    await this.select(field).click();
    await this.page.getByRole("option", { name: option, exact: true }).click();
  }

  private async confirmUnlessApplied(
    confirmLabel: string,
    applied: Locator,
  ): Promise<void> {
    const confirm = this.page.getByRole("button", {
      name: confirmLabel,
      exact: true,
    });

    await expect(confirm.or(applied).first()).toBeVisible();
    if (await confirm.isVisible()) await confirm.click();
    await expect(applied).toBeVisible();
  }

  async chooseTrainingDays(days: string): Promise<void> {
    await this.chooseOption("Training days", days);
    await this.confirmUnlessApplied(
      "Rebuild sessions",
      this.select("Training days").filter({ hasText: days }),
    );
  }

  async makeRestDay(weekday: string): Promise<void> {
    await this.page.getByRole("button", { name: `${weekday} options` }).click();
    await this.page
      .getByRole("menuitem", { name: "Rest", exact: true })
      .click();
    await this.confirmUnlessApplied(
      "Change day",
      this.dayCard(weekday).filter({ hasText: "Rest" }),
    );
  }

  async expectDay(weekday: string, plan: string): Promise<void> {
    await expect(this.dayCard(weekday)).toContainText(plan);
  }

  async expectTrainingDays(days: string): Promise<void> {
    await expect(this.select("Training days")).toHaveText(days);
  }

  async chooseLevel(level: string): Promise<void> {
    await expect(async () => {
      await this.select("Level").click();
      await expect(
        this.page.getByRole("option", { name: level, exact: true }),
      ).toBeVisible({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
    }).toPass();
    await this.page.getByRole("option", { name: level, exact: true }).click();
  }

  async expectLevel(level: string): Promise<void> {
    await expect(this.select("Level")).toHaveText(level);
  }

  private get editingModes(): Locator {
    return this.page.getByRole("tablist", { name: "Editing mode" });
  }

  private pencilOf(name: string): Locator {
    return this.page.getByRole("button", {
      name: `Edit ${name}`,
      exact: true,
    });
  }

  private textField(accessibleName: string): Locator {
    return this.page.getByRole("textbox", {
      name: accessibleName,
      exact: true,
    });
  }

  /** Goes to a section of the Texts outline, such as the Overview where the coach writes what changed. */
  async openTextsSection(section: string): Promise<void> {
    await this.sectionList
      .getByRole("button", { name: section })
      .first()
      .click();
    await expect(this.placeHeading(section)).toBeVisible();
  }

  async openTexts(): Promise<void> {
    const texts = this.editingModes.getByRole("tab", {
      name: "Texts",
      exact: true,
    });

    await clickUntil(texts, (within) =>
      expect(texts).toHaveAttribute("aria-selected", "true", within),
    );
    await expect(this.page).toHaveURL(/\/program\/draft\/texts(#.*)?$/);
  }

  /** Opens the written text's pencil and starts a new last paragraph, or goes straight to the empty field, then types into it as the coach does: `**bold**` marks a bold word, a new line starts a paragraph. */
  async writeText(name: string, text: string): Promise<void> {
    const pencil = this.pencilOf(name);
    const names = FIELD_NAMES[name] ?? { empty: name, open: name };

    if (await pencil.isVisible()) {
      await clickUntil(pencil, (within) =>
        expect(this.textField(names.open)).toBeFocused(within),
      );
      await this.page.keyboard.press(END_OF_TEXT);
      await this.page.keyboard.press("Enter");
    } else {
      await this.textField(names.empty).click();
    }
    for (const part of text.split(BOLD_MARKS).filter(Boolean)) {
      const bold = part.startsWith("**");

      if (bold) await this.page.keyboard.press(BOLD_SHORTCUT);
      await this.page.keyboard.type(bold ? part.slice(2, -2) : part);
      if (bold) await this.page.keyboard.press(BOLD_SHORTCUT);
    }
  }

  async finishText(name: string): Promise<void> {
    await this.page
      .getByRole("button", { name: `Done editing ${name}`, exact: true })
      .click();
    await expect(this.pencilOf(name)).toBeVisible();
  }

  async expectText(name: string, text: string): Promise<void> {
    await expect(this.pencilOf(name)).toBeVisible();
    await expect(this.page.getByRole("main").getByText(text)).toBeVisible();
  }

  async expectBoldWord(text: string, word: string): Promise<void> {
    await expect(
      this.page.getByRole("main").getByText(text).getByRole("strong"),
    ).toHaveText(word);
  }

  async expectTextsProgress(entry: string, line: string): Promise<void> {
    await expect(
      this.sectionList
        .getByRole("button")
        .filter({ hasText: entry })
        .filter({ hasText: line }),
    ).toBeVisible();
  }

  async expectSaved(): Promise<void> {
    await expect(this.draftLine).toHaveText(/ · Saved$/);
  }

  async expectSaveState(state: string): Promise<void> {
    await expect(this.draftLine).toContainText(`· ${state}`);
  }

  async failSaves(): Promise<void> {
    await this.page.route(SAVE_REQUEST, (route) =>
      route.fulfill({ status: 500, body: "" }),
    );
  }

  async letSavesThrough(): Promise<void> {
    await this.page.unroute(SAVE_REQUEST);
  }

  async expectFailedSave(): Promise<void> {
    await expect(this.page.getByRole("alert")).toContainText(
      "A connection or server problem is stopping your latest changes from saving.",
    );
    await this.expectNoSaveState();
  }

  async tryAgainNow(): Promise<void> {
    await this.page.getByRole("button", { name: "Try again now" }).click();
  }

  async expectRecovered(place: string): Promise<void> {
    await expect(this.page.getByRole("alert")).toHaveCount(0);
    await this.expectSaved();
    await this.expectPlaceHeadingFocused(place);
  }

  async expectChangedElsewhere(): Promise<void> {
    await expect(
      this.page.getByRole("alertdialog", {
        name: "This draft changed elsewhere",
      }),
    ).toBeVisible();
    await this.expectSaveState("Changed elsewhere");
  }

  async pressEscape(): Promise<void> {
    await this.page.keyboard.press("Escape");
  }

  async reload(): Promise<void> {
    await this.page.getByRole("button", { name: "Reload" }).click();
    await expect(this.page.getByRole("alertdialog")).toHaveCount(0);
  }

  async goBackToClient(fullName: string): Promise<void> {
    await this.page.getByRole("link", { name: `Back to ${fullName}` }).click();
  }

  async expectLeaveWarning(): Promise<void> {
    await expect(
      this.page.getByRole("dialog", { name: "Unsaved changes" }),
    ).toBeVisible();
  }

  async keepEditing(fullName: string): Promise<void> {
    await this.page.getByRole("button", { name: "Keep editing" }).click();
    await expect(
      this.page.getByRole("link", { name: `Back to ${fullName}` }),
    ).toBeFocused();
  }

  async leaveWithoutSaving(): Promise<void> {
    await this.page
      .getByRole("button", { name: "Leave without saving" })
      .click();
  }

  private get addBlockDialog(): Locator {
    return this.page.getByRole("dialog", { name: "Add a block" });
  }

  private confirmation(title: string): Locator {
    return this.page.getByRole("alertdialog", { name: title, exact: true });
  }

  private blockRow(position: number): Locator {
    return this.blockRows.nth(position - 1);
  }

  private blockWeeks(position: number): Locator {
    return this.page.getByRole("spinbutton", {
      name: `Weeks of block ${position}`,
    });
  }

  private dayMenu(weekday: string): Locator {
    return this.page.getByRole("button", { name: `${weekday} options` });
  }

  private menuItem(name: string): Locator {
    return this.page.getByRole("menuitem", { name, exact: true });
  }

  async expectSaving(): Promise<void> {
    await expect(this.draftLine).toHaveText(/ · Saving…$/);
  }

  async expectNoSaveState(): Promise<void> {
    await expect(this.draftLine).toHaveText(/ · v\d+ draft$/);
  }

  async chooseLanguage(language: string): Promise<void> {
    await this.chooseOption("Language", language);
  }

  async expectLanguage(language: string): Promise<void> {
    await expect(this.select("Language")).toHaveText(language);
  }

  private get timeline(): Locator {
    return this.page.getByRole("toolbar", { name: "Plan weeks" });
  }

  async expectTimelineWeek(name: string): Promise<void> {
    await expect(
      this.timeline.getByRole("button", { name, exact: true }),
    ).toBeVisible();
  }

  /** No week, key or summary line of the overview speaks of a check-in form day. */
  async expectNoCheckInFormDay(): Promise<void> {
    await expect(
      this.timeline.getByRole("button", { name: /check-in form/i }),
    ).toHaveCount(0);
    await expect(this.page.getByRole("main")).not.toContainText(
      /check-in form|every two weeks/i,
    );
  }

  async openTimelineWeek(name: string): Promise<void> {
    await this.timeline.getByRole("button", { name, exact: true }).click();
  }

  async typeBlockWeeks(position: number, weeks: string): Promise<void> {
    await this.blockWeeks(position).fill(weeks);
  }

  async leaveBlockWeeks(position: number): Promise<void> {
    await this.blockWeeks(position).blur();
  }

  async expectBlockWeeks(position: number, weeks: string): Promise<void> {
    await expect(this.blockWeeks(position)).toHaveValue(weeks);
  }

  async expectBlockWeeksFixedAtOne(position: number): Promise<void> {
    await expect(this.blockWeeks(position)).toHaveValue("1");
    await expect(this.blockWeeks(position)).toBeDisabled();
    await expect(this.blockRow(position)).toContainText(
      "A deload is always 1 week",
    );
  }

  async chooseBlockType(position: number, type: string): Promise<void> {
    await this.chooseOption(`Type of block ${position}`, type);
  }

  async openAddBlockFromPlan(): Promise<void> {
    await this.page
      .getByRole("main")
      .getByRole("button", { name: "Add block", exact: true })
      .click();
    await expect(this.addBlockDialog).toBeVisible();
  }

  async expectProposedBlock(type: string, weeks: string): Promise<void> {
    await expect(
      this.addBlockDialog.getByRole("combobox", { name: "Type" }),
    ).toHaveText(type);
    await expect(
      this.addBlockDialog.getByRole("spinbutton", { name: "Weeks" }),
    ).toHaveValue(weeks);
  }

  async expectProposedWeeksFixed(): Promise<void> {
    await expect(
      this.addBlockDialog.getByRole("spinbutton", { name: "Weeks" }),
    ).toBeDisabled();
    await expect(this.addBlockDialog).toContainText("A Deload lasts one week");
  }

  async cancelAddBlock(): Promise<void> {
    await this.addBlockDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(this.addBlockDialog).toHaveCount(0);
    await expect(
      this.page
        .getByRole("main")
        .getByRole("button", { name: "Add block", exact: true }),
    ).toBeFocused();
  }

  async confirmAddBlock(): Promise<void> {
    await this.addBlockDialog
      .getByRole("button", { name: "Add block" })
      .click();
    await expect(this.addBlockDialog).toHaveCount(0);
  }

  async expectPlaceHeadingFocused(place: string): Promise<void> {
    await expect(this.placeHeading(place)).toBeFocused();
  }

  async expectProblemOnBlock(position: number, problem: string): Promise<void> {
    await expect(this.blockRow(position)).toContainText(problem);
  }

  async expectNoProblemOnBlock(
    position: number,
    problem: string,
  ): Promise<void> {
    await expect(this.blockRow(position)).not.toContainText(problem);
  }

  async askToRemoveBlockFromPlan(
    position: number,
    type: string,
  ): Promise<void> {
    await this.page
      .getByRole("button", { name: `Remove block ${position}, ${type}` })
      .click();
  }

  async expectConfirmationNaming(
    title: string,
    lost: readonly string[],
  ): Promise<void> {
    await expect(this.confirmation(title)).toBeVisible();
    for (const line of lost) {
      await expect(
        this.confirmation(title)
          .getByRole("listitem")
          .filter({ hasText: line })
          .first(),
      ).toBeVisible();
    }
  }

  async expectNoConfirmation(): Promise<void> {
    await expect(this.page.getByRole("alertdialog")).toHaveCount(0);
  }

  async cancelConfirmation(title: string): Promise<void> {
    await this.confirmation(title)
      .getByRole("button", { name: "Cancel" })
      .click();
    await expect(this.confirmation(title)).toHaveCount(0);
  }

  async confirm(title: string, confirmLabel: string): Promise<void> {
    await this.confirmation(title)
      .getByRole("button", { name: confirmLabel, exact: true })
      .click();
    await expect(this.confirmation(title)).toHaveCount(0);
  }

  async expectRemoveButtonFocused(
    position: number,
    type: string,
  ): Promise<void> {
    await expect(
      this.page.getByRole("button", {
        name: `Remove block ${position}, ${type}`,
      }),
    ).toBeFocused();
  }

  async expectBlockOpenerFocused(
    position: number,
    type: string,
  ): Promise<void> {
    await expect(
      this.page.getByRole("button", {
        name: new RegExp(`^Open block ${position}, ${escapedPattern(type)}:`),
      }),
    ).toBeFocused();
  }

  async expectSuggestion(text: string): Promise<void> {
    await expect(this.blockRows).toHaveCount(0);
    await expect(this.page.getByRole("main")).toContainText(text);
  }

  async useSuggestion(): Promise<void> {
    await this.page.getByRole("button", { name: "Use suggestion" }).click();
  }

  async dragBlockAbove(type: string, targetPosition: number): Promise<void> {
    const handle = this.page.getByRole("button", {
      name: `Reorder ${type} block`,
    });
    const dropLine = this.page.locator(
      `[data-testid="block-drop-line-${targetPosition - 1}"]`,
    );
    const from = await handle.boundingBox();
    const to = await dropLine.boundingBox();
    if (!from || !to) throw new Error("The block rows are not on screen.");
    const x = from.x + from.width / 2;
    const startY = from.y + from.height / 2;
    const endY = to.y + to.height / 2;

    await expect(async () => {
      await this.page.mouse.move(x, startY);
      await this.page.mouse.down();
      for (let step = 1; step <= 10; step += 1) {
        await this.page.mouse.move(x, startY + ((endY - startY) * step) / 10);
      }
      await this.page.mouse.up();
      await expect(this.page.getByRole("status")).toContainText(
        `${type} block moved`,
        { timeout: HYDRATION_RETRY_TIMEOUT_MS },
      );
    }).toPass();
  }

  async sessionsOfDayMenu(weekday: string): Promise<string[]> {
    await this.dayMenu(weekday).click();
    await this.menuItem("Session").click();
    const sessions = this.page.getByRole("menu").last().getByRole("menuitem");
    await expect(sessions.first()).toBeVisible();
    const names = await sessions.allTextContents();
    await this.page.keyboard.press("Escape");
    await this.page.keyboard.press("Escape");
    await expect(this.page.getByRole("menu")).toHaveCount(0);

    return names.map((name) => name.trim());
  }

  async putSessionOnDayByKeyboard(
    weekday: string,
    session: string,
  ): Promise<void> {
    await this.dayMenu(weekday).focus();
    await this.page.keyboard.press("Enter");
    await expect(this.menuItem("Session")).toBeFocused();
    await this.page.keyboard.press("ArrowRight");
    const item = this.menuItem(session);
    await expect(item).toBeVisible();
    const maxPresses = await this.page.getByRole("menuitem").count();
    for (let press = 0; press < maxPresses; press += 1) {
      if (await item.evaluate((element) => element === document.activeElement))
        break;
      await this.page.keyboard.press("ArrowDown");
    }
    await expect(item).toBeFocused();
    await this.page.keyboard.press("Enter");
    await expect(this.page.getByRole("menu")).toHaveCount(0);
    await expect(this.dayMenu(weekday)).toBeFocused();
  }

  async chooseDayKind(weekday: string, kind: "Cardio" | "Rest"): Promise<void> {
    await this.dayMenu(weekday).click();
    await this.menuItem(kind).click();
  }

  async expectDayMenuFocused(weekday: string): Promise<void> {
    await expect(this.dayMenu(weekday)).toBeFocused();
  }

  private spokenText(scope: Locator): Promise<string> {
    return scope.evaluate((root) => {
      const parts: string[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest("[aria-hidden='true']")) continue;
        parts.push(node.textContent ?? "");
      }

      return parts.join(" ").replace(/\s+/g, " ").trim();
    });
  }

  async expectDaySpoken(weekday: string, spoken: string): Promise<void> {
    await expect
      .poll(() => this.spokenText(this.dayCard(weekday)))
      .toBe(`${weekday} ${spoken}`);
  }

  async expectOpenDaySpoken(spoken: RegExp): Promise<void> {
    await expect
      .poll(() => this.spokenText(this.week.getByRole("tabpanel")))
      .toMatch(spoken);
  }

  async expectBlockActions(actions: readonly string[]): Promise<void> {
    await this.page.getByRole("button", { name: "Block actions" }).click();
    await expect(this.page.getByRole("menu").getByRole("menuitem")).toHaveText([
      ...actions,
    ]);
    await this.page.keyboard.press("Escape");
    await expect(
      this.page.getByRole("button", { name: "Block actions" }),
    ).toBeFocused();
  }

  async resetToSplit(): Promise<void> {
    const blockActions = this.page.getByRole("button", {
      name: "Block actions",
    });
    await blockActions.click();
    await this.menuItem("Reset to split").click();
    // The reset runs once the menu has closed, and focus then returns to Block actions.
    await expect(blockActions).toBeFocused();
  }

  async removeBlockFromHeader(): Promise<void> {
    await this.page.getByRole("button", { name: "Block actions" }).click();
    await this.menuItem("Remove block").click();
  }

  async chooseBlockHeaderType(type: string): Promise<void> {
    await this.chooseOption("Block type", type);
  }

  async chooseSplit(split: string): Promise<void> {
    await this.chooseOption("Split", split);
    await this.confirmUnlessApplied(
      "Rebuild sessions",
      this.select("Split").filter({ hasText: split }),
    );
  }

  async chooseTrainingDaysExpectingConfirmation(days: string): Promise<void> {
    await this.chooseOption("Training days", days);
  }

  async expectTrainingDaysFocused(): Promise<void> {
    await expect(this.select("Training days")).toBeFocused();
  }

  private get calibrationSwitch(): Locator {
    return this.page.getByRole("switch", { name: "Calibration week" });
  }

  async switchCalibrationByKeyboard(): Promise<void> {
    await this.calibrationSwitch.focus();
    await this.page.keyboard.press("Space");
  }

  async expectCalibrationOn(): Promise<void> {
    await expect(this.calibrationSwitch).toBeVisible();
    await expect(this.calibrationSwitch).toBeChecked();
  }

  async expectNoCalibration(): Promise<void> {
    await expect(this.calibrationSwitch).toHaveCount(0);
  }

  async expectCalibrationExplained(): Promise<void> {
    const hint = this.page.getByRole("button", {
      name: "What a calibration week is",
    });
    await hint.focus();
    await this.page.keyboard.press("Enter");
    await expect(
      this.page.getByRole("tooltip").or(this.page.getByRole("dialog")).first(),
    ).toBeVisible();
    await this.page.keyboard.press("Escape");
  }

  async nameSplit(name: string): Promise<void> {
    await this.page
      .getByRole("textbox", { name: "Split name", exact: true })
      .fill(name);
  }

  async expectSplitName(name: string): Promise<void> {
    await expect(
      this.page.getByRole("textbox", { name: "Split name", exact: true }),
    ).toHaveValue(name);
  }

  async expectSelectReads(field: string, value: string): Promise<void> {
    await expect(this.select(field)).toHaveText(value);
  }

  async expectTrainingDayChoices(choices: readonly string[]): Promise<void> {
    await this.select("Training days").click();
    await expect(this.page.getByRole("option")).toHaveText([...choices]);
    await this.page.keyboard.press("Escape");
  }

  async expectEditingLockedBehindChangedElsewhere(): Promise<void> {
    const dialog = this.page.getByRole("alertdialog", {
      name: "This draft changed elsewhere",
    });
    await expect(dialog.getByRole("button")).toHaveText(["Reload"]);
    await expect(dialog.getByRole("button", { name: "Reload" })).toBeFocused();
    await expect(this.select("Level")).toHaveCount(0);
    await this.page.mouse.click(4, 4);
    await expect(dialog).toBeVisible();
    await this.page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Reload" })).toBeFocused();
  }

  private releaseGate(): { released: Promise<void>; release: () => void } {
    let release: () => void = () => {};
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });

    return { released, release };
  }

  private async holdSavesThen(
    answer: (route: Route) => Promise<void>,
  ): Promise<() => void> {
    const { released, release } = this.releaseGate();
    await this.page.route(SAVE_REQUEST, async (route) => {
      await released;
      await answer(route);
    });

    return release;
  }

  async holdSaves(): Promise<() => void> {
    return this.holdSavesThen((route) => route.continue());
  }

  async holdFailingSaves(): Promise<() => void> {
    return this.holdSavesThen((route) =>
      route.fulfill({ status: 500, body: "" }),
    );
  }

  async expectTryingAgain(): Promise<void> {
    const button = this.page.getByRole("button", { name: "Trying again…" });
    await expect(button).toBeVisible();
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toBeFocused();
    await this.expectNoSaveState();
  }

  async expectTryAgainNowFocused(): Promise<void> {
    await expect(
      this.page.getByRole("button", { name: "Try again now" }),
    ).toBeFocused();
  }

  async expectStillFailing(): Promise<void> {
    await this.expectFailedSave();
    await expect(this.page.getByRole("alert")).toHaveCount(1);
  }

  async expectFailedAlertGone(): Promise<void> {
    await expect(this.page.getByRole("alert")).toHaveCount(0);
  }

  async expectBackLinkFocused(fullName: string): Promise<void> {
    await expect(
      this.page.getByRole("link", { name: `Back to ${fullName}` }),
    ).toBeFocused();
  }

  async expectLandmarks(): Promise<void> {
    await expect(
      this.page.getByRole("main", { name: "Program editor" }),
    ).toHaveCount(1);
    await expect(
      this.page.getByRole("navigation", { name: "Editor" }),
    ).toHaveCount(1);
    await expect(
      this.page.getByRole("navigation", { name: "Program sections" }),
    ).toHaveCount(1);
    await expect(
      this.page.getByRole("complementary", { name: "Program outline" }),
    ).toHaveCount(1);
    await expect(this.page.getByRole("banner")).toHaveCount(1);
  }

  async openSectionsDrawerByKeyboard(): Promise<void> {
    const trigger = this.page.getByRole("button", { name: "Program sections" });
    await trigger.focus();
    await this.page.keyboard.press("Enter");
    await expect(
      this.page.getByRole("dialog", { name: "Program outline" }),
    ).toBeVisible();
  }

  async openBlockFromDrawerByKeyboard(
    position: number,
    type: string,
  ): Promise<void> {
    const drawer = this.page.getByRole("dialog", { name: "Program outline" });
    await tabTo(
      this.page,
      drawer.getByRole("button", {
        name: new RegExp(`^${position}\\s?${escapedPattern(type)}`),
      }),
    );
    await this.page.keyboard.press("Enter");
    await expect(drawer).toHaveCount(0);
    await this.expectOnBlock(position, type);
  }

  async closeSectionsDrawerByEscape(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(
      this.page.getByRole("dialog", { name: "Program outline" }),
    ).toHaveCount(0);
    await expect(
      this.page.getByRole("button", { name: "Program sections" }),
    ).toBeFocused();
  }

  async expectNoRunningAnimations(): Promise<void> {
    const running = await this.page.evaluate(() =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            Number(animation.effect?.getComputedTiming().duration ?? 0) > 1,
        )
        .map((animation) => {
          if (animation instanceof CSSTransition) {
            return animation.transitionProperty;
          }
          if (animation instanceof CSSAnimation) return animation.animationName;

          return "script";
        }),
    );

    expect(running).toEqual([]);
  }

  async openSectionsDrawer(): Promise<void> {
    await expect(async () => {
      await this.page.getByRole("button", { name: "Program sections" }).click();
      await expect(
        this.page.getByRole("dialog", { name: "Program outline" }),
      ).toBeVisible({ timeout: HYDRATION_RETRY_TIMEOUT_MS });
    }).toPass();
  }

  async openBlockFromDrawer(position: number, type: string): Promise<void> {
    await this.page
      .getByRole("dialog", { name: "Program outline" })
      .getByRole("button", {
        name: new RegExp(`^${position}\\s?${escapedPattern(type)}`),
      })
      .click();
    await expect(
      this.page.getByRole("dialog", { name: "Program outline" }),
    ).toHaveCount(0);
    await this.expectOnBlock(position, type);
  }

  async chooseDayTab(weekday: string): Promise<void> {
    await this.week
      .getByRole("tablist", { name: "Days" })
      .getByRole("tab", { name: new RegExp(`^${weekday}`) })
      .click();
    await expect(
      this.week.getByRole("tabpanel").getByRole("heading", { name: weekday }),
    ).toBeVisible();
  }

  async expectOpenSessionOffered(): Promise<void> {
    await expect(
      this.page.getByRole("button", { name: "Open session" }),
    ).toHaveCount(1);
  }

  async expectNoOpenSessionOffered(): Promise<void> {
    await expect(
      this.page.getByRole("button", { name: "Open session" }),
    ).toHaveCount(0);
  }

  async openClientProfile(): Promise<void> {
    await this.page.getByRole("button", { name: "Client profile" }).click();
  }

  async openLibraryFromDraftActions(): Promise<void> {
    await this.draftActions.click();
    await this.page
      .getByRole("menuitem", { name: "Exercise library", exact: true })
      .click();
  }

  async toggleLatestCheckInForm(): Promise<void> {
    await this.page
      .getByRole("button", { name: LATEST_CHECK_IN_FORM, exact: true })
      .click();
  }

  async openLatestCheckInFormByKeyboard(): Promise<void> {
    const item = this.menuItem(LATEST_CHECK_IN_FORM);

    await tabTo(this.page, this.draftActions);
    await this.page.keyboard.press("Enter");
    await expect(item).toBeFocused();
    await this.page.keyboard.press("Enter");
  }

  async expectDraftActionsFocused(): Promise<void> {
    await expect(this.draftActions).toBeFocused();
  }

  async openClientProfileFromDraftActions(): Promise<void> {
    await this.draftActions.click();
    await this.page.getByRole("menuitem", { name: "Client profile" }).click();
  }

  async expectClientProfile(
    name: string,
    facts: Readonly<Record<string, string>>,
  ): Promise<void> {
    const profile = this.page.getByRole("dialog", { name });

    await expect(profile.getByRole("term")).toHaveText(Object.keys(facts));
    await expect(profile.getByRole("definition")).toHaveText(
      Object.values(facts),
    );
  }

  async closeClientProfile(name: string): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.page.getByRole("dialog", { name })).toHaveCount(0);
  }

  async expectOnlyDayMenusAndSessionFacesInTheWeek(
    sessionDays: number,
  ): Promise<void> {
    await expect(this.week.getByRole("button")).toHaveCount(7 + sessionDays);
    await expect(
      this.week.getByRole("button", { name: /^[A-Z][a-z]+day options$/ }),
    ).toHaveCount(7);
  }

  private get draftActions(): Locator {
    return this.page.getByRole("button", { name: "Draft actions" });
  }

  private get draftReview(): Locator {
    return this.page.getByRole("dialog", { name: "Review the draft" });
  }

  private get publishDialog(): Locator {
    return this.page.getByRole("dialog", { name: /^Publish version \d+$/ });
  }

  private get discardConfirmation(): Locator {
    return this.page.getByRole("dialog", { name: "Discard this draft?" });
  }

  async openStrengthDay(sessionName: string): Promise<void> {
    const face = this.week.getByRole("button", {
      name: new RegExp(escapedPattern(sessionName)),
    });
    const openName = this.page.getByRole("textbox", { name: "Session name" });

    await expect(async () => {
      const alreadyOpen =
        (await openName.isVisible()) &&
        (await openName.inputValue()) === sessionName;

      if (!alreadyOpen) await face.click();
      await expect(openName).toHaveValue(sessionName, {
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  private get segments(): Locator {
    return this.page
      .getByRole("list", { name: "Segments", exact: true })
      .locator(":scope > li");
  }

  private get segmentsHeading(): Locator {
    return this.page.getByRole("heading", { name: "Segments", exact: true });
  }

  private segmentCard(position: number): Locator {
    return this.segments.nth(position - 1).getByRole("article");
  }

  private segmentHandle(position: number): Locator {
    return this.segmentCard(position)
      .locator("span[aria-hidden='true']:has(svg)")
      .first();
  }

  async dragFromLibraryOntoSegment(
    exercise: string,
    position: number,
  ): Promise<void> {
    await this.libraryPanel.dragOnto(exercise, this.segmentCard(position));
  }

  async dragFromLibraryOntoSegments(exercise: string): Promise<void> {
    await this.libraryPanel.dragOnto(exercise, this.segmentsHeading);
  }

  async openCardioDay(weekday: string): Promise<void> {
    const face = this.dayCard(weekday).getByRole("button", {
      name: /^(?!.* options$)/,
    });

    await actUntil(
      async () => {
        if (!(await this.segmentsHeading.isVisible())) await face.click();
      },
      (within) => expect(this.segmentsHeading).toBeVisible(within),
    );
  }

  async chooseCardioPreset(preset: string): Promise<void> {
    await this.page
      .getByRole("group", { name: "Start from" })
      .getByRole("button", { name: preset, exact: true })
      .click();
  }

  async expectCardioSessionMinutes(
    session: string,
    minutes: string,
  ): Promise<void> {
    await expect(
      this.page
        .getByRole("article", { name: session, exact: true })
        .getByText(minutes, { exact: true }),
    ).toBeVisible();
  }

  async changeRounds(position: number, rounds: number): Promise<void> {
    const field = this.segmentCard(position).getByRole("spinbutton", {
      name: "Rounds",
      exact: true,
    });

    await field.fill(String(rounds));
    await field.blur();
    await expect(field).toHaveValue(String(rounds));
  }

  async expectSegmentKinds(kinds: readonly string[]): Promise<void> {
    await expect(this.segments).toHaveCount(kinds.length);
    for (const [index, kind] of kinds.entries()) {
      await expect(this.segmentCard(index + 1)).toHaveAccessibleName(
        new RegExp(`^${escapedPattern(kind)}`),
      );
    }
  }

  async expectSteadyExercise(
    position: number,
    exercise: string,
  ): Promise<void> {
    await expect(this.segmentCard(position)).toHaveAccessibleName(
      new RegExp(`^Steady ${escapedPattern(exercise)}`),
    );
  }

  async openLibraryForSteadyExercise(
    position: number,
    exercise: string,
  ): Promise<void> {
    await this.segmentCard(position)
      .getByRole("button", { name: `Replace ${exercise}`, exact: true })
      .click();
  }

  async expectSegmentMinutes(position: number, minutes: number): Promise<void> {
    await expect(
      this.segmentCard(position).getByRole("spinbutton", {
        name: "Minutes",
        exact: true,
      }),
    ).toHaveValue(String(minutes));
  }

  async expectIntervalExercises(
    position: number,
    exercises: readonly string[],
  ): Promise<void> {
    await expect(
      this.segmentCard(position)
        .getByRole("list", { name: "Interval exercises" })
        .getByRole("listitem"),
    ).toHaveText(
      exercises.map((exercise) => new RegExp(escapedPattern(exercise))),
    );
  }

  async dragSegmentBefore(position: number, target: number): Promise<void> {
    const from = await this.segmentHandle(position).boundingBox();
    const to = await this.segmentCard(target).boundingBox();
    if (!from || !to) throw new Error("The segments are not on screen.");
    const x = from.x + from.width / 2;

    await dragBetween(
      this.page,
      { x, y: from.y + from.height / 2 },
      { x, y: to.y + to.height / 2 },
    );
  }

  async openPublishDialog(): Promise<void> {
    await expect(async () => {
      await this.page
        .getByRole("button", { name: "Publish", exact: true })
        .click();
      await expect(this.publishDialog).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  async expectPublishRefusals(rows: readonly string[]): Promise<void> {
    await expect(
      this.publishDialog
        .getByRole("list", { name: "Before you can publish" })
        .getByRole("listitem"),
    ).toContainText([...rows]);
  }

  private draftCountButton(label: string): Locator {
    return this.page.getByRole("button", { name: label, exact: true });
  }

  async expectDraftCount(label: string): Promise<void> {
    await expect(this.draftCountButton(label)).toBeVisible();
  }

  async openDraftReview(label: string): Promise<void> {
    await clickUntil(this.draftCountButton(label), (within) =>
      expect(this.draftReview).toBeVisible(within),
    );
  }

  async closeDraftReview(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.draftReview).toHaveCount(0);
  }

  private warningsIn(dialog: Locator): Locator {
    return dialog
      .getByRole("region", { name: /worth a look$/ })
      .getByRole("listitem");
  }

  async expectDraftReviewRefusals(rows: readonly string[]): Promise<void> {
    await expect(
      this.draftReview
        .getByRole("list", { name: "Before you can publish" })
        .getByRole("listitem"),
    ).toContainText([...rows]);
  }

  async expectDraftReviewWarnings(rows: readonly string[]): Promise<void> {
    await expect(this.warningsIn(this.draftReview)).toContainText([...rows]);
  }

  async followDraftReviewWarning(
    warning: string,
    place: string,
  ): Promise<void> {
    await this.draftReview
      .getByRole("button", { name: new RegExp(escapedPattern(warning)) })
      .click();
    await expect(this.draftReview).toHaveCount(0);
    await this.expectPlaceHeadingFocused(place);
  }

  async expectPublishWarnings(rows: readonly string[]): Promise<void> {
    await expect(this.warningsIn(this.publishDialog)).toContainText([...rows]);
  }

  async expectNothingRefusingPublish(label: PublishLabel): Promise<void> {
    await expect(
      this.publishDialog.getByText(
        "The client sees this version as soon as you publish it.",
      ),
    ).toBeVisible();
    await expect(
      this.publishDialog.getByRole("list", { name: "Before you can publish" }),
    ).toHaveCount(0);
    await expect(
      this.publishDialog.getByRole("button", { name: label, exact: true }),
    ).toBeEnabled();
  }

  async followPublishRefusal(row: string, place: string): Promise<void> {
    await this.publishDialog
      .getByRole("button", { name: new RegExp(escapedPattern(row)) })
      .click();
    await expect(this.publishDialog).toHaveCount(0);
    await this.expectPlaceHeadingFocused(place);
  }

  async publishAsOffered(): Promise<void> {
    await this.publishDialog
      .getByRole("button", { name: /^Publish(?: anyway)?$/ })
      .click();
  }

  async publish(label: PublishLabel): Promise<void> {
    await this.publishDialog
      .getByRole("button", { name: label, exact: true })
      .click();
  }

  async openDiscardConfirmation(): Promise<void> {
    await this.draftActions.click();
    await this.page
      .getByRole("menuitem", { name: "Discard draft", exact: true })
      .click();
    await expect(this.discardConfirmation).toBeVisible();
  }

  async keepDraft(): Promise<void> {
    await this.discardConfirmation
      .getByRole("button", { name: "Keep editing", exact: true })
      .click();
    await expect(this.discardConfirmation).toHaveCount(0);
  }

  async discardDraft(): Promise<void> {
    await this.discardConfirmation
      .getByRole("button", { name: "Discard draft", exact: true })
      .click();
  }
}
