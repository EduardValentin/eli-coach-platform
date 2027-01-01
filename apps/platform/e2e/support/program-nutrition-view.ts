import { expect, type Locator, type Page } from "@playwright/test";

import {
  CYCLE_PHASES,
  type CyclePhase,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { isFocused, tabTo } from "./keyboard";
import { actUntil, clickUntil } from "./locator-text";
import { expectMacroTiles, type MacroValues } from "./macro-tiles";

type ProgramView = "Training" | "Nutrition";

/** The Training / Nutrition switch of a program page and what Nutrition shows, the same for the client and the coach. */
export class ProgramNutritionView {
  constructor(private readonly page: Page) {}

  private get viewSwitch(): Locator {
    return this.page.getByRole("tablist", { name: "View", exact: true });
  }

  private viewTab(view: ProgramView): Locator {
    return this.viewSwitch.getByRole("tab", { name: view, exact: true });
  }

  private dayCard(day: string): Locator {
    return this.page.getByRole("region", {
      name: `${day}'s targets`,
      exact: true,
    });
  }

  private get notesCard(): Locator {
    return this.page.getByRole("region", {
      name: "Coach's notes",
      exact: true,
    });
  }

  async choose(view: ProgramView): Promise<void> {
    await clickUntil(this.viewTab(view), (within) =>
      expect(this.viewTab(view)).toHaveAttribute(
        "aria-selected",
        "true",
        within,
      ),
    );
  }

  /** Tabs to the view shown now, then moves to the other with an arrow key. */
  async moveByKeyboard({
    from,
    to,
  }: {
    from: ProgramView;
    to: ProgramView;
  }): Promise<void> {
    await actUntil(
      async () => {
        await tabTo(this.page, this.viewTab(from));
        await this.page.keyboard.press("ArrowRight");
      },
      (within) =>
        expect(this.viewTab(to)).toHaveAttribute(
          "aria-selected",
          "true",
          within,
        ),
    );
    expect(await isFocused(this.viewTab(to))).toBe(true);
  }

  async expectShown(view: ProgramView): Promise<void> {
    await expect(this.viewTab(view)).toHaveAttribute("aria-selected", "true");
  }

  async expectNoSwitch(): Promise<void> {
    await expect(this.viewSwitch).toHaveCount(0);
    await expect(
      this.page.getByRole("tab", { name: "Nutrition", exact: true }),
    ).toHaveCount(0);
  }

  /** `day` as the card names it: "Today" or a weekday. */
  async expectTargets(day: string, targets: MacroValues): Promise<void> {
    await expect(this.dayCard(day)).toHaveCount(1);
    await expectMacroTiles(this.dayCard(day), targets);
  }

  /** The day names this cycle phase beside its targets, and no other. */
  async expectPhase(day: string, phase: CyclePhase): Promise<void> {
    await expect(
      this.dayCard(day).getByText(
        new RegExp(`^(?:${CYCLE_PHASES.join("|")})$`, "i"),
      ),
    ).toHaveText([new RegExp(`^${phase}$`, "i")]);
  }

  /** Every meal the day shows, in its order, each as it reads from its time to its last item. */
  async expectMeals(day: string, meals: readonly string[]): Promise<void> {
    await expect(
      this.dayCard(day)
        .getByRole("listitem")
        .filter({ has: this.page.getByRole("time") }),
    ).toHaveText(meals, { useInnerText: true });
  }

  async expectNotesOnce(notes: string): Promise<void> {
    await expect(this.notesCard).toHaveCount(1);
    await expect(this.notesCard).toContainText(notes);
    await expect(
      this.page.getByText(notes, { exact: true }).filter({ visible: true }),
    ).toHaveCount(1);
  }

  async expectNoNotes(notes: string): Promise<void> {
    await expect(this.notesCard).toHaveCount(0);
    await expect(
      this.page.getByText(notes, { exact: true }).filter({ visible: true }),
    ).toHaveCount(0);
  }
}
