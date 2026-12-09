import { expect, type Locator, type Page } from "@playwright/test";

import {
  clockTimeOf,
  shortDayOf,
  shortMomentOf,
  shownTimePatternOf,
  spacedPattern,
} from "./check-in-moments";
import type { PickedCheckIn } from "./check-in-picker-dialog";
import { checkInsListed, type CheckInTab } from "./check-in-tabs";
import type { CheckInToolbar } from "./check-in-toolbar";
import type { ConfirmationLabels } from "./confirmation-dialog";
import { DisabledAction } from "./disabled-action";
import { isFocused, tabTo } from "./keyboard";
import { HYDRATION_RETRY_TIMEOUT_MS } from "./locator-text";

type CheckInMenuItem = "Reschedule" | "Cancel";

export type PagedListing = {
  tab: CheckInTab;
  listed: Locator;
  pages: CheckInToolbar;
};

export type RescheduleHoldBack = "moves_exhausted" | "later_week";

type WeekTally = {
  listed: number;
  adHoc: number;
  perWeek: number[];
};

type ClashTally = { clashes: number; joinable: number };

export const CANCEL_CHECK_IN_LABELS: ConfirmationLabels = {
  title: "Cancel this check-in?",
  confirm: "Cancel check-in",
  dismiss: "Keep",
};

const MENU_TRIGGER = /^More actions for the check-in on /;
const CLASH_BADGE = "Clash";
export const AD_HOC = "Ad-hoc";
const CANCELLED_BADGE = "Cancelled";
const RESCHEDULE_HELD_BACK_REASONS: Record<RescheduleHoldBack, string> = {
  moves_exhausted: "This check-in has already been moved twice.",
  later_week:
    "You can move only your next weekly check-in; your coach can move the later ones.",
};
const PROPOSE_DIALOG_TITLE = "Propose a new time";
const ARROW_SETTLE_MS = 250;

export class CheckInRows {
  constructor(private readonly page: Page) {}

  private get menu() {
    return this.page.getByRole("menu");
  }

  private get proposeDialog() {
    return this.page.getByRole("dialog", { name: PROPOSE_DIALOG_TITLE });
  }

  private async tallyShownPage(
    listing: PagedListing,
    weeks: readonly PickedCheckIn[],
    tally: WeekTally,
  ): Promise<void> {
    await expect(checkInsListed(this.page, listing.tab).first()).toBeVisible();
    tally.listed += await listing.listed.count();
    tally.adHoc += await listing.listed.filter({ hasText: AD_HOC }).count();
    for (const [index, week] of weeks.entries()) {
      tally.perWeek[index] += await this.listedAt(listing.listed, week).count();
    }
  }

  private async tallyClashesOnShownPage(
    listing: PagedListing,
    tally: ClashTally,
  ): Promise<void> {
    tally.clashes += await listing.listed
      .filter({ has: this.page.getByText(CLASH_BADGE, { exact: true }) })
      .count();
    tally.joinable += await listing.listed
      .filter({ has: this.page.getByRole("link", { name: "Join Meet" }) })
      .count();
  }

  private triggerOf(row: Locator): Locator {
    return row.getByRole("button", { name: MENU_TRIGGER });
  }

  private itemNamed(item: CheckInMenuItem): Locator {
    return this.menu.getByRole("menuitem", { name: item, exact: true });
  }

  private rescheduleActionOf(
    row: Locator,
    holdBack: RescheduleHoldBack,
  ): DisabledAction {
    return new DisabledAction(this.page, {
      button: this.itemNamed("Reschedule"),
      opens: this.proposeDialog,
      reason: RESCHEDULE_HELD_BACK_REASONS[holdBack],
      focusByKeyboard: () => this.focusItemByKeyboard(row, "Reschedule"),
    });
  }

  private async openMenu(row: Locator): Promise<void> {
    await expect(async () => {
      if (!(await this.menu.isVisible())) {
        await this.triggerOf(row).click();
      }
      await expect(this.menu).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  private async openMenuByKeyboard(row: Locator): Promise<void> {
    await expect(async () => {
      if (!(await this.menu.isVisible())) {
        await tabTo(this.page, this.triggerOf(row));
        await this.page.keyboard.press("Enter");
      }
      await expect(this.menu).toBeVisible({
        timeout: HYDRATION_RETRY_TIMEOUT_MS,
      });
    }).toPass();
  }

  private async focusItemByKeyboard(
    row: Locator,
    item: CheckInMenuItem,
  ): Promise<void> {
    await this.openMenuByKeyboard(row);
    const target = this.itemNamed(item);

    await expect(async () => {
      if (!(await isFocused(target))) {
        await this.page.keyboard.press("ArrowDown");
      }
      expect(await isFocused(target)).toBe(true);
    }).toPass({ intervals: [ARROW_SETTLE_MS] });
  }

  private async closeMenu(row: Locator): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.menu).toBeHidden();
    await expect(this.triggerOf(row)).toBeFocused();
  }

  async choose(row: Locator, item: CheckInMenuItem): Promise<void> {
    await this.openMenu(row);
    await this.itemNamed(item).click();
  }

  async chooseByKeyboard(row: Locator, item: CheckInMenuItem): Promise<void> {
    await this.focusItemByKeyboard(row, item);
    await this.page.keyboard.press("Enter");
  }

  async expectRescheduleBlocked(
    row: Locator,
    holdBack: RescheduleHoldBack,
  ): Promise<void> {
    await this.openMenu(row);
    await this.rescheduleActionOf(row, holdBack).expectBlocked();
    await this.closeMenu(row);
  }

  async expectRescheduleAllowed(row: Locator): Promise<void> {
    await this.openMenu(row);
    await expect(this.itemNamed("Reschedule")).toBeEnabled();
    await expect(this.itemNamed("Reschedule")).not.toHaveAttribute(
      "aria-disabled",
    );
    await this.closeMenu(row);
  }

  async expectRescheduleReasonOnHover(
    row: Locator,
    holdBack: RescheduleHoldBack,
  ): Promise<void> {
    await this.openMenu(row);
    await this.rescheduleActionOf(row, holdBack).expectReasonOnHover();
    await this.closeMenu(row);
  }

  async expectRescheduleReasonOnFocus(
    row: Locator,
    holdBack: RescheduleHoldBack,
  ): Promise<void> {
    await this.rescheduleActionOf(row, holdBack).expectReasonOnFocus();
    await this.closeMenu(row);
  }

  async expectRescheduleReasonOnTap(
    row: Locator,
    holdBack: RescheduleHoldBack,
  ): Promise<void> {
    await this.openMenu(row);
    await this.rescheduleActionOf(row, holdBack).expectReasonOnTap();
    await this.closeMenu(row);
  }

  async expectMenuFocused(row: Locator): Promise<void> {
    await expect(this.triggerOf(row)).toBeFocused();
  }

  async expectNoMenu(row: Locator): Promise<void> {
    await expect(row).toBeVisible();
    await expect(this.triggerOf(row)).toHaveCount(0);
  }

  async expectNoActions(row: Locator): Promise<void> {
    await expect(row).toBeVisible();
    await expect(row.getByRole("button")).toHaveCount(0);
  }

  async expectShownAt(row: Locator, shown: PickedCheckIn): Promise<void> {
    const { startsAt, timeZone } = shown;

    await expect(row).toContainText(
      new RegExp(spacedPattern(shortDayOf(startsAt, timeZone))),
    );
    await expect(row).toContainText(shownTimePatternOf(startsAt, timeZone));
  }

  async expectEarlierTimeStruck(
    row: Locator,
    earlier: PickedCheckIn,
  ): Promise<void> {
    await expect(row.locator("s")).toHaveText(
      new RegExp(
        `^${spacedPattern(shortMomentOf(earlier.startsAt, earlier.timeZone))}$`,
      ),
    );
  }

  async expectRescheduledFrom(
    row: Locator,
    earlier: PickedCheckIn,
  ): Promise<void> {
    await expect(
      row.getByRole("button", {
        name: new RegExp(
          `^Rescheduled from ${spacedPattern(shortMomentOf(earlier.startsAt, earlier.timeZone))}$`,
        ),
      }),
    ).toBeVisible();
    await expect(row.locator("s")).toHaveCount(0);
  }

  private async tallyEveryPage(
    listing: PagedListing,
    weeks: readonly PickedCheckIn[],
    onShownPage: () => Promise<void> = async () => undefined,
  ): Promise<WeekTally> {
    const tally: WeekTally = {
      listed: 0,
      adHoc: 0,
      perWeek: weeks.map(() => 0),
    };

    await listing.pages.visitEveryPageThenReturnToFirst(async () => {
      await this.tallyShownPage(listing, weeks, tally);
      await onShownPage();
    });

    return tally;
  }

  async expectEveryWeekListedOnce(
    listing: PagedListing,
    weeks: readonly PickedCheckIn[],
  ): Promise<void> {
    const tally = await this.tallyEveryPage(listing, weeks);

    expect(tally).toEqual({
      listed: weeks.length,
      adHoc: 0,
      perWeek: weeks.map(() => 1),
    });
  }

  async expectEveryWeekListedOnceAsClash(
    listing: PagedListing,
    weeks: readonly PickedCheckIn[],
  ): Promise<void> {
    const clashTally: ClashTally = { clashes: 0, joinable: 0 };
    const tally = await this.tallyEveryPage(listing, weeks, () =>
      this.tallyClashesOnShownPage(listing, clashTally),
    );

    expect({ ...tally, ...clashTally }).toEqual({
      listed: weeks.length,
      adHoc: 0,
      clashes: weeks.length,
      joinable: 0,
      perWeek: weeks.map(() => 1),
    });
  }

  listedAt(listed: Locator, shown: PickedCheckIn): Locator {
    const { startsAt, timeZone } = shown;

    return listed
      .filter({
        hasText: new RegExp(
          `${spacedPattern(shortDayOf(startsAt, timeZone))}(?!\\d)`,
        ),
      })
      .filter({
        hasText: new RegExp(
          `(?<!\\d)${spacedPattern(clockTimeOf(startsAt, timeZone))}`,
        ),
      });
  }

  async expectCancelled(row: Locator): Promise<void> {
    await expect(row.getByText(CANCELLED_BADGE, { exact: true })).toBeVisible();
  }

  async expectNotCancelled(row: Locator): Promise<void> {
    await expect(row).toBeVisible();
    await expect(row.getByText(CANCELLED_BADGE, { exact: true })).toHaveCount(
      0,
    );
  }

  async expectClash(row: Locator): Promise<void> {
    await expect(row.getByText(CLASH_BADGE, { exact: true })).toBeVisible();
    await expect(row.getByRole("link", { name: "Join Meet" })).toHaveCount(0);
  }

  async expectNoCancel(row: Locator): Promise<void> {
    await this.openMenu(row);
    await expect(this.itemNamed("Reschedule")).toBeVisible();
    await expect(this.itemNamed("Cancel")).toHaveCount(0);
    await this.closeMenu(row);
  }
}
