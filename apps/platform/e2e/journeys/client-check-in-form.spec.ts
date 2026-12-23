import { expect } from "@playwright/test";

import {
  ClientCheckInFormPage,
  nextPlanWeekDayOf,
  sentReasonUntil,
  type CheckInFormEntries,
} from "../support/client-check-in-form-page";
import { test } from "../support/fixtures";
import { nextMiddayUtcFrom } from "../support/pinned-days";
import {
  samplePhotoOf,
  UNSUPPORTED_TYPE_PHOTO,
} from "../support/sample-photos";
import { mealPlanPdf } from "../support/sample-resources";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setDesktopViewport,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const ONE_PLAN_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const ENTRIES: CheckInFormEntries = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: "3",
  wentWell: "Every session done on the planned day.",
  wasHard: "The last set of squats.",
  pain: { where: "Left knee", when: "Going down stairs" },
  nutritionEase: 2,
  nutritionComment: "Hard to reach the protein target.",
  anythingElse: "Travelling next week.",
};

let publishedAt = new Date(0);

test.beforeEach(
  async ({
    exerciseRequests,
    page,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    serverClock,
    signIn,
    signInAsCoach,
    wallClock,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    publishedAt = nextMiddayUtcFrom(wallClock.read());
    serverClock.moveTo(publishedAt);
    await programSeed.publishedFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
  },
);

test(
  "a client fills in her check-in form on a phone by keyboard, sends it, and finds the control switched off with its reason",
  { tag: "@critical" },
  async ({ clientProgram, page }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    await setPhoneViewport(page);
    await clientProgram.open();
    await expectNoHorizontalScroll(page);

    // act
    await clientProgram.openCheckInFormByKeyboard();

    // assert
    await checkInForm.expectOpen();
    await expectNoHorizontalScroll(page);

    // act
    await checkInForm.fillInByKeyboard(ENTRIES);
    await checkInForm.sendByKeyboard();

    // assert
    await checkInForm.expectConfirmation();
    await expectNoHorizontalScroll(page);

    // act
    await checkInForm.goBackToProgram();

    // assert
    await clientProgram.expectOpen();
    await expectNoHorizontalScroll(page);
    const sent = clientProgram.sentCheckInFormAction(
      sentReasonUntil(nextPlanWeekDayOf(publishedAt)),
      checkInForm.form,
    );
    await sent.expectBlocked();
    await sent.expectReasonOnFocus();
  },
);

test(
  "the check-in form on a desktop width matches the approved layout's parts",
  { tag: "@completeness" },
  async ({ clientProgram, page }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    await setDesktopViewport(page);

    // act
    await clientProgram.open();

    // assert
    await clientProgram.expectCheckInFormControlBesideTitle();

    // act
    await clientProgram.openCheckInFormByKeyboard();

    // assert
    await checkInForm.expectOpen();
    await checkInForm.expectOneCardWithAutoWidthSend();
  },
);

test(
  "a client adds her log pages to her check-in form, sees a wrong file refused, removes one and sends",
  { tag: "@completeness" },
  async ({ clientProgram, page }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    const photo = samplePhotoOf("front");
    const pdf = await mealPlanPdf();
    await setPhoneViewport(page);
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await checkInForm.expectOpen();
    await checkInForm.fillInByKeyboard(ENTRIES);

    // act
    await checkInForm.addLogPages([photo, pdf]);

    // assert
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.logPage(pdf.name)).toContainText("Added");

    // act
    await checkInForm.addLogPages([UNSUPPORTED_TYPE_PHOTO]);

    // assert
    await expect(
      checkInForm.logPage(UNSUPPORTED_TYPE_PHOTO.name),
    ).toContainText("Not a photo or a PDF.");
    await expect(checkInForm.logPagesProblem()).toContainText(
      `${UNSUPPORTED_TYPE_PHOTO.name} was not added.`,
    );
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.logPage(pdf.name)).toContainText("Added");
    const pdfId = await checkInForm.attachmentIdOf(pdf.name);

    // act
    await checkInForm.removeLogPage(photo.name);

    // assert
    await expect(checkInForm.logPage(photo.name)).toHaveCount(0);
    await checkInForm.expectFocusInLogPages();

    // act
    const sentBody = await checkInForm.sendByKeyboard();

    // assert
    await checkInForm.expectConfirmation();
    expect(sentBody.attachments).toEqual([pdfId]);
  },
);

test(
  "a client's unfinished check-in form with a log page is kept when she leaves and reloads, is sent, and her next form starts empty",
  { tag: "@completeness" },
  async ({ clientProgram, page, serverClock }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    const photo = samplePhotoOf("front");
    const started = {
      overallFeeling: ENTRIES.overallFeeling,
      energy: ENTRIES.energy,
      wentWell: ENTRIES.wentWell,
    };
    await setPhoneViewport(page);
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await checkInForm.expectOpen();

    // act
    await checkInForm.fillInByKeyboard(started);
    const photoId = await checkInForm.addLogPage(photo);

    // assert
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.saveLine).toBeVisible();

    // act
    await checkInForm.goBackToProgram();
    await clientProgram.expectOpen();
    await clientProgram.openCheckInFormByKeyboard();

    // assert
    await checkInForm.expectOpen();
    await checkInForm.expectAnswers(started);
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.saveLine).toBeVisible();

    // act
    await setDesktopViewport(page);
    await page.reload();

    // assert
    await checkInForm.expectOpen();
    await checkInForm.expectAnswers(started);
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.saveLine).toBeVisible();

    // act
    await checkInForm.fillInByKeyboard({
      sleep: ENTRIES.sleep,
      sessionsDone: ENTRIES.sessionsDone,
      wasHard: ENTRIES.wasHard,
      pain: ENTRIES.pain,
      nutritionEase: ENTRIES.nutritionEase,
      nutritionComment: ENTRIES.nutritionComment,
      anythingElse: ENTRIES.anythingElse,
    });
    const sentBody = await checkInForm.sendByKeyboard();

    // assert
    await checkInForm.expectConfirmation();
    expect(sentBody.attachments).toEqual([photoId]);

    // act
    serverClock.moveTo(new Date(publishedAt.getTime() + ONE_PLAN_WEEK_MS));
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();

    // assert
    await checkInForm.expectOpen();
    await checkInForm.expectEmpty();
    await expect(checkInForm.saveLine).toHaveCount(0);
  },
);
