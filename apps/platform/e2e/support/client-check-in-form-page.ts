import { expect, type Locator, type Page } from "@playwright/test";

import { CLIENT_CHECK_INS_PATH } from "~/bounded-contexts/clients/check-ins/public/paths";
import { attachmentAddedSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import {
  CHECK_IN_FORMS_API_PATHS,
  CLIENT_CHECK_IN_FORM_PATH,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";

import { FileChoosers } from "./file-choosers";
import { tabTo } from "./keyboard";
import type { SampleResource } from "./sample-resources";

const SUBMISSIONS_PATH = new RegExp(
  `^${CHECK_IN_FORMS_API_PATHS.submissions}(?:\\.data)?$`,
);
const ATTACHMENTS_PATH = new RegExp(
  `^${CHECK_IN_FORMS_API_PATHS.attachments}(?:\\.data)?$`,
);
const TITLE = "Check-in form";
const SEND = "Send to my coach";
const CONFIRMATION = "Your coach has your check-in form";
const CHECK_IN_CALLS_LINK = "Go to check-in calls";
const SENT_FORMS_LINK = "See your sent check-in forms";
const LOG_PAGES_CAPTION = /^Photos of your log pages/;
const LOG_PAGES_PICKER = "Add photos or a PDF";
const SAVED = "Saved";
const RATING_STEPS = 5;
const KEY_HOLD_MS = 50;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_PLAN_WEEK = 7;

type Rating = 2 | 3 | 4 | 5;

export type CheckInFormEntries = {
  overallFeeling: Rating;
  energy: Rating;
  sleep: Rating;
  sessionsDone: string;
  wentWell: string;
  wasHard: string;
  pain: { where: string; when: string };
  nutritionEase: Rating;
  nutritionComment: string;
  anythingElse: string;
};

const QUESTIONS = {
  overallFeeling: "How did you feel overall?",
  energy: "How was your energy?",
  sleep: "How did you sleep?",
  sessionsDone: "Sessions done",
  wentWell: "What went well?",
  wasHard: "What was hard or did not work?",
  pain: "Any pain or discomfort?",
  painWhere: "Where do you feel it?",
  painWhen: "When do you feel it?",
  nutritionEase: "How easy was the nutrition guidance to follow?",
  nutritionComment: "Comment on nutrition",
  anythingElse: "Anything else for your coach?",
} as const;

/** The day her next plan week starts, as the reason names it, when her program was published at `publishedAt`, a midday UTC that is the same day in her zone. */
export function nextPlanWeekDayOf(publishedAt: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(
    new Date(publishedAt.getTime() + DAYS_PER_PLAN_WEEK * MILLISECONDS_PER_DAY),
  );
}

export function sentReasonUntil(day: string): string {
  return `You sent your check-in form. You can send the next one from ${day}.`;
}

export class ClientCheckInFormPage {
  private readonly fileChoosers: FileChoosers;

  constructor(private readonly page: Page) {
    this.fileChoosers = new FileChoosers(page);
  }

  get form(): Locator {
    return this.page.getByRole("form", { name: TITLE, exact: true });
  }

  private get heading(): Locator {
    return this.page.getByRole("heading", { name: TITLE, exact: true });
  }

  private get sendButton(): Locator {
    return this.form.getByRole("button", { name: SEND, exact: true });
  }

  private choiceGroup(question: string): Locator {
    return this.form.getByRole("radiogroup", {
      name: `${question} (required)`,
      exact: true,
    });
  }

  private textAnswer(question: string): Locator {
    return this.form.getByRole("textbox", { name: question });
  }

  async expectOpen(): Promise<void> {
    await expect(this.page).toHaveURL(
      (url) => url.pathname === CLIENT_CHECK_IN_FORM_PATH,
    );
    await expect(this.heading).toBeVisible();
    await expect(this.form).toBeVisible();
  }

  // The radio group selects on an arrow key only while the key is held down, as a person's key is.
  private async pressKey(key: "ArrowRight" | "Space"): Promise<void> {
    await this.page.keyboard.press(key, { delay: KEY_HOLD_MS });
  }

  private async rateByKeyboard(
    question: string,
    rating: Rating,
  ): Promise<void> {
    const group = this.choiceGroup(question);
    const radios = group.getByRole("radio");

    await expect(radios).toHaveCount(RATING_STEPS);
    await tabTo(this.page, group);
    await expect(radios.first()).toBeFocused();
    for (let step = 1; step < rating; step += 1) {
      await this.pressKey("ArrowRight");
      await expect(radios.nth(step)).toBeFocused();
      await expect(radios.nth(step)).toBeChecked();
    }
    await expect(
      group.getByRole("radio", { name: String(rating), exact: true }),
    ).toBeChecked();
  }

  private async typeByKeyboard(target: Locator, text: string): Promise<void> {
    await tabTo(this.page, target);
    await this.page.keyboard.type(text);
    await expect(target).toHaveValue(text);
  }

  private async answerPainByKeyboard(
    pain: CheckInFormEntries["pain"],
  ): Promise<void> {
    const group = this.choiceGroup(QUESTIONS.pain);
    const yes = group.getByRole("radio", { name: "Yes", exact: true });

    await tabTo(this.page, group);
    await expect(yes).toBeFocused();
    await this.pressKey("Space");
    await expect(yes).toBeChecked();
    await this.typeByKeyboard(this.textAnswer(QUESTIONS.painWhere), pain.where);
    await this.typeByKeyboard(this.textAnswer(QUESTIONS.painWhen), pain.when);
  }

  /** Fills in the given answers in the form's order, moving forward by keyboard. */
  async fillInByKeyboard(entries: Partial<CheckInFormEntries>): Promise<void> {
    if (entries.overallFeeling) {
      await this.rateByKeyboard(
        QUESTIONS.overallFeeling,
        entries.overallFeeling,
      );
    }
    if (entries.energy) {
      await this.rateByKeyboard(QUESTIONS.energy, entries.energy);
    }
    if (entries.sleep) {
      await this.rateByKeyboard(QUESTIONS.sleep, entries.sleep);
    }
    if (entries.sessionsDone !== undefined) {
      await this.typeByKeyboard(this.sessionsDoneAnswer, entries.sessionsDone);
    }
    if (entries.wentWell !== undefined) {
      await this.typeByKeyboard(
        this.textAnswer(QUESTIONS.wentWell),
        entries.wentWell,
      );
    }
    if (entries.wasHard !== undefined) {
      await this.typeByKeyboard(
        this.textAnswer(QUESTIONS.wasHard),
        entries.wasHard,
      );
    }
    if (entries.pain) {
      await this.answerPainByKeyboard(entries.pain);
    }
    if (entries.nutritionEase) {
      await this.rateByKeyboard(QUESTIONS.nutritionEase, entries.nutritionEase);
    }
    if (entries.nutritionComment !== undefined) {
      await this.typeByKeyboard(
        this.textAnswer(QUESTIONS.nutritionComment),
        entries.nutritionComment,
      );
    }
    if (entries.anythingElse !== undefined) {
      await this.typeByKeyboard(
        this.textAnswer(QUESTIONS.anythingElse),
        entries.anythingElse,
      );
    }
  }

  private get sessionsDoneAnswer(): Locator {
    return this.form.getByRole("spinbutton", { name: QUESTIONS.sessionsDone });
  }

  private async expectRating(question: string, rating: Rating): Promise<void> {
    await expect(
      this.choiceGroup(question).getByRole("radio", {
        name: String(rating),
        exact: true,
      }),
    ).toBeChecked();
  }

  /** Every answer given is shown as she entered it. */
  async expectAnswers(
    entries: Pick<CheckInFormEntries, "overallFeeling" | "energy" | "wentWell">,
  ): Promise<void> {
    await this.expectRating(QUESTIONS.overallFeeling, entries.overallFeeling);
    await this.expectRating(QUESTIONS.energy, entries.energy);
    await expect(this.textAnswer(QUESTIONS.wentWell)).toHaveValue(
      entries.wentWell,
    );
  }

  /** Nothing is answered and no log page is attached. */
  async expectEmpty(): Promise<void> {
    await expect(this.form.getByRole("radio", { checked: true })).toHaveCount(
      0,
    );
    await expect(this.sessionsDoneAnswer).toHaveValue("");
    for (const textbox of await this.form.getByRole("textbox").all()) {
      await expect(textbox).toHaveValue("");
    }
    await expect(this.logPages.getByRole("listitem")).toHaveCount(0);
  }

  /** The visible save line, not its spoken twin in the live region. */
  get saveLine(): Locator {
    return this.page
      .getByRole("main")
      .getByText(SAVED, { exact: true })
      .and(this.page.locator(":not([role=status])"));
  }

  private get logPages(): Locator {
    return this.form.getByRole("group", { name: LOG_PAGES_CAPTION });
  }

  logPage(name: string): Locator {
    return this.logPages.getByRole("listitem", { name, exact: true });
  }

  async addLogPages(files: readonly SampleResource[]): Promise<void> {
    const picker = this.logPages.getByLabel(LOG_PAGES_PICKER, { exact: true });

    await tabTo(this.page, picker);
    await expect(picker).toBeFocused();
    await this.fileChoosers.choose([...files], () =>
      this.page.keyboard.press("Enter"),
    );
  }

  /** Adds one log page and answers the id the server gave it. */
  async addLogPage(file: SampleResource): Promise<string> {
    const added = this.page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        ATTACHMENTS_PATH.test(new URL(response.url()).pathname),
    );

    await this.addLogPages([file]);
    const response = await added;
    expect(response.ok()).toBe(true);

    return attachmentAddedSchema.parse(await response.json()).attachment.id;
  }

  async removeLogPage(name: string): Promise<void> {
    const remove = this.logPage(name).getByRole("button", {
      name: `Remove ${name}`,
      exact: true,
    });

    await tabTo(this.page, remove);
    await this.page.keyboard.press("Enter");
  }

  logPagesProblem(): Locator {
    return this.logPages.getByRole("status");
  }

  async expectFocusInLogPages(): Promise<void> {
    await expect(this.logPages.locator(":focus")).toHaveCount(1);
  }

  async attachmentIdOf(name: string): Promise<string> {
    const href = await this.logPage(name)
      .getByRole("link", { name, exact: true })
      .getAttribute("href");
    const id = href?.split("/").at(-1);
    if (!id) throw new Error(`The log page ${name} has no attachment address.`);

    return id;
  }

  async sendByKeyboard(): Promise<{ attachments: string[] }> {
    const sent = this.page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        SUBMISSIONS_PATH.test(new URL(response.url()).pathname),
    );

    await tabTo(this.page, this.sendButton);
    await this.page.keyboard.press("Enter");
    const response = await sent;
    expect(response.ok()).toBe(true);

    return response.request().postDataJSON() as { attachments: string[] };
  }

  async expectConfirmation(): Promise<void> {
    const confirmation = this.page
      .getByRole("status")
      .filter({ hasText: CONFIRMATION });

    await expect(
      confirmation.getByText(CONFIRMATION, { exact: true }),
    ).toBeVisible();
    await expect(
      confirmation.getByRole("link", {
        name: CHECK_IN_CALLS_LINK,
        exact: true,
      }),
    ).toHaveAttribute("href", CLIENT_CHECK_INS_PATH);
    await expect(this.form).toHaveCount(0);
    await expect(this.heading).toBeFocused();
  }

  async followSentFormsLink(): Promise<void> {
    await this.page
      .getByRole("status")
      .filter({ hasText: CONFIRMATION })
      .getByRole("link", { name: SENT_FORMS_LINK, exact: true })
      .click();
  }

  async goBackToProgram(): Promise<void> {
    await this.page
      .getByRole("main")
      .getByRole("link", { name: "Program", exact: true })
      .click();
  }

  /** On a desktop width the whole form sits in one card and the send control keeps its own width. */
  async expectOneCardWithAutoWidthSend(): Promise<void> {
    const layout = await this.form.evaluate((form, send) => {
      const card = form.parentElement;
      const button = [...form.querySelectorAll("button")].find(
        (element) => element.textContent?.trim() === send,
      );
      if (!card || !button) return null;

      const cardBox = card.getBoundingClientRect();
      const formBox = form.getBoundingClientRect();
      const buttonBox = button.getBoundingClientRect();

      return {
        cardFramed: getComputedStyle(card).boxShadow !== "none",
        formInsideCard:
          formBox.top >= cardBox.top &&
          formBox.bottom <= cardBox.bottom &&
          formBox.left >= cardBox.left &&
          formBox.right <= cardBox.right,
        sendAutoWidth: buttonBox.width < formBox.width / 2,
      };
    }, SEND);

    expect(layout).toEqual({
      cardFramed: true,
      formInsideCard: true,
      sendAutoWidth: true,
    });
  }
}
