import { expect, type Locator, type Page } from "@playwright/test";

import { answerIn, photoControlIn } from "./coach-check-in-form-page";
import { tabTo } from "./keyboard";
import { expectImageLoaded } from "./loaded-images";
import { escapedPattern } from "./locator-text";

const TITLE = "Latest check-in form";

export type ReadLatestCheckInForm = {
  sentMoment: string;
  pain: { where: string; when: string };
  answers: Readonly<Record<string, string>>;
};

export class LatestCheckInFormPanel {
  constructor(private readonly page: Page) {}

  private get pane(): Locator {
    return this.page.getByRole("complementary", { name: TITLE, exact: true });
  }

  private get drawer(): Locator {
    return this.page.getByRole("dialog", { name: TITLE, exact: true });
  }

  private get panel(): Locator {
    return this.pane.or(this.drawer);
  }

  private photoViewer(name: string): Locator {
    return this.page.getByRole("dialog", {
      name: new RegExp(`^${escapedPattern(name)} · `),
    });
  }

  async expectBesideDraft(): Promise<void> {
    await expect(this.pane).toBeVisible();
    await expect(
      this.page.getByRole("main", { name: "Program editor" }),
    ).toBeVisible();
  }

  async expectOverDraftWithFocus(): Promise<void> {
    await expect(this.drawer).toBeVisible();
    await expect(
      this.drawer.getByRole("group", { name: TITLE, exact: true }),
    ).toBeFocused();
  }

  async expectForm(form: ReadLatestCheckInForm): Promise<void> {
    await expect(
      this.panel.getByText(`Sent ${form.sentMoment}`, { exact: true }),
    ).toBeVisible();
    await expect(
      this.panel.getByRole("heading", { level: 3 }).first(),
    ).toHaveText("Pain reported");
    await expect(answerIn(this.panel, "Where")).toHaveText(form.pain.where);
    await expect(answerIn(this.panel, "When")).toHaveText(form.pain.when);
    for (const [question, answer] of Object.entries(form.answers)) {
      await expect(answerIn(this.panel, question)).toHaveText(answer);
    }
  }

  async expectNoneSent(): Promise<void> {
    await expect(this.panel.getByRole("status")).toHaveText(
      "She has not sent a check-in form yet.",
    );
  }

  async openPhotoByKeyboard(name: string): Promise<void> {
    await tabTo(this.page, photoControlIn(this.drawer, name));
    await this.page.keyboard.press("Enter");
  }

  async expectPhotoAbovePanel(name: string): Promise<void> {
    const viewer = this.photoViewer(name);

    await expectImageLoaded(viewer.getByRole("img", { name, exact: true }));
    await expect
      .poll(() =>
        viewer.evaluate((frame) => {
          const { left, top, width, height } = frame.getBoundingClientRect();
          const inset = 8;

          return [
            [left + width / 2, top + height / 2],
            [left + inset, top + inset],
            [left + width - inset, top + height - inset],
          ].every(([x, y]) => frame.contains(document.elementFromPoint(x, y)));
        }),
      )
      .toBe(true);
  }

  async closePhotoByKeyboard(name: string): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.photoViewer(name)).toHaveCount(0);
    await expect(photoControlIn(this.drawer, name)).toBeFocused();
  }

  async downloadByKeyboard(name: string): Promise<void> {
    const link = this.drawer.getByRole("link", {
      name: `Download ${name}`,
      exact: true,
    });

    await tabTo(this.page, link);
    const download = this.page.waitForEvent("download");
    await this.page.keyboard.press("Enter");

    expect((await download).suggestedFilename()).toBe(name);
    await expect(this.drawer).toBeVisible();
  }

  async closeByKeyboard(): Promise<void> {
    await this.page.keyboard.press("Escape");
    await this.expectClosed();
  }

  async expectClosed(): Promise<void> {
    await expect(this.panel).toHaveCount(0);
  }
}
