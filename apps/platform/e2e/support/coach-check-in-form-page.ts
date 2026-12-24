import { expect, type Locator, type Page } from "@playwright/test";

import { coachCheckInFormPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { tabTo } from "./keyboard";
import { expectImageLoaded } from "./loaded-images";
import { escapedPattern } from "./locator-text";

const TITLE = "Check-in form";

export type ReadCheckInForm = {
  clientId: string;
  clientName: string;
  sentMoment: string;
  ratings: Readonly<Record<string, number>>;
  answers: Readonly<Record<string, string>>;
  files: readonly string[];
};

export function answerIn(form: Locator, question: string): Locator {
  return form
    .getByRole("term")
    .filter({ hasText: new RegExp(`^${escapedPattern(question)}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

export function photoControlIn(form: Locator, name: string): Locator {
  return form.getByRole("button", {
    name: new RegExp(`^${escapedPattern(name)}`),
  });
}

export class CoachCheckInFormPage {
  constructor(private readonly page: Page) {}

  private get main(): Locator {
    return this.page.getByRole("main");
  }

  private get viewer(): Locator {
    return this.page.getByRole("dialog");
  }

  private photoControl(name: string): Locator {
    return photoControlIn(this.main, name);
  }

  private answerTo(question: string): Locator {
    return answerIn(this.main, question);
  }

  async expectForm(form: ReadCheckInForm): Promise<void> {
    const formAddress = coachCheckInFormPath({
      clientId: form.clientId,
      formId: "",
    });

    await expect(this.page).toHaveURL((url) =>
      url.pathname.startsWith(formAddress),
    );
    await expect(
      this.main.getByRole("heading", { name: TITLE, exact: true }),
    ).toBeVisible();
    await expect(
      this.main.getByRole("link", { name: `Back to ${form.clientName}` }),
    ).toBeVisible();
    await expect(
      this.main.getByText(`Sent ${form.sentMoment}`, { exact: true }),
    ).toBeVisible();
    for (const [question, rating] of Object.entries(form.ratings)) {
      await expect(this.answerTo(question)).toHaveText(
        new RegExp(`^${rating}\\s*/ 5$`),
      );
    }
    for (const [question, answer] of Object.entries(form.answers)) {
      await expect(this.answerTo(question)).toHaveText(answer);
    }
    await expect(
      this.main
        .getByRole("list", { name: "Log pages", exact: true })
        .getByRole("listitem"),
    ).toContainText([...form.files]);
    await expect(this.page.getByRole("textbox")).toHaveCount(0);
  }

  async openPhotoByKeyboard(name: string): Promise<void> {
    await tabTo(this.page, this.photoControl(name));
    await this.page.keyboard.press("Enter");
  }

  async expectPhotoFullScreen(name: string): Promise<void> {
    await expect(this.viewer).toBeVisible();
    await expectImageLoaded(
      this.viewer.getByRole("img", { name, exact: true }),
    );
  }

  async closePhotoByKeyboard(name: string): Promise<void> {
    await this.page.keyboard.press("Escape");
    await expect(this.viewer).toHaveCount(0);
    await expect(this.photoControl(name)).toBeFocused();
  }

  async expectDownload(name: string, savedAs: string): Promise<void> {
    const download = this.page.waitForEvent("download");
    await this.main
      .getByRole("link", { name: `Download ${name}`, exact: true })
      .click();

    expect((await download).suggestedFilename()).toBe(savedAs);
  }

  async goBackToClient(clientName: string): Promise<void> {
    await this.main
      .getByRole("link", { name: `Back to ${clientName}` })
      .click();
  }
}
