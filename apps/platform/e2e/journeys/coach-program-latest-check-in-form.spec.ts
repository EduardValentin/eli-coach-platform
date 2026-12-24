import { expect } from "@playwright/test";

import {
  ClientCheckInFormPage,
  type CheckInFormEntries,
} from "../support/client-check-in-form-page";
import type { ClientProgramPage } from "../support/client-program-page";
import { sentMomentOf } from "../support/client-sent-check-in-forms-page";
import { test } from "../support/fixtures";
import {
  LatestCheckInFormPanel,
  type ReadLatestCheckInForm,
} from "../support/latest-check-in-form-panel";
import { nextMiddayUtcFrom } from "../support/pinned-days";
import { samplePhotoOf } from "../support/sample-photos";
import { mealPlanPdf } from "../support/sample-resources";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import type { SubmittedClient } from "../support/submitted-clients";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const COACH_TIME_ZONE = "Europe/Bucharest";
const CHANGE_NOTE_FIELD = "What changed and why";
const CHANGE_NOTE = "Fewer lunges while the knee settles.";

const ENTRIES = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: "3",
  wentWell: "Every squat felt steady.",
  wasHard: "The last set of lunges.",
  pain: { where: "Left knee", when: "Going down stairs" },
  nutritionEase: 2,
} satisfies Partial<CheckInFormEntries>;

const READ_ENTRIES = {
  pain: ENTRIES.pain,
  answers: {
    "What went well?": ENTRIES.wentWell,
    "What was hard or did not work?": ENTRIES.wasHard,
    "Anything else for your coach?": "Not answered",
  },
} satisfies Omit<ReadLatestCheckInForm, "sentMoment">;

test.use({ timezoneId: COACH_TIME_ZONE });

let client: SubmittedClient;
let sentMoment = "";

test.beforeEach(
  async ({
    exerciseRequests,
    page,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    serverClock,
    signInAsCoach,
    wallClock,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await provisionCoach();
    client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    const sentAt = nextMiddayUtcFrom(wallClock.read());
    sentMoment = sentMomentOf(sentAt, COACH_TIME_ZONE);
    serverClock.moveTo(sentAt);
    await programSeed.publishedFor(client.clientId);
    await setTallDesktopViewport(page);
  },
);

test.describe("with a check-in form the client has sent", () => {
  const photo = samplePhotoOf("front");
  let pdfName = "";

  async function sendForm(
    clientProgram: ClientProgramPage,
    clientForm: ClientCheckInFormPage,
  ): Promise<void> {
    const pdf = await mealPlanPdf();
    pdfName = pdf.name;
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await clientForm.expectOpen();
    await clientForm.fillInByKeyboard(ENTRIES);
    await clientForm.addLogPages([photo, pdf]);
    await expect(clientForm.logPage(photo.name)).toContainText("Added");
    await expect(clientForm.logPage(pdf.name)).toContainText("Added");
    await clientForm.sendByKeyboard();
    await clientForm.expectConfirmation();
  }

  test.beforeEach(
    async ({ clientProgram, page, publicNav, signIn, signInAsCoach }) => {
      await page.goto("/");
      await publicNav.signOut();
      await page.goto("/store");
      await signIn();
      await sendForm(clientProgram, new ClientCheckInFormPage(page));
      await page.goto("/");
      await publicNav.signOut();
      await page.goto("/store");
      await signInAsCoach();
    },
  );

  test(
    "the coach reads it over her draft by keyboard on a phone, with its photo and PDF, and returns to the draft",
    { tag: "@completeness" },
    async ({ coachProgramPage, page, programBuilder }) => {
      // arrange
      const formPanel = new LatestCheckInFormPanel(page);
      await coachProgramPage.open(client.clientId);
      await coachProgramPage.startNewVersion();
      await programBuilder.openOverview();
      await setPhoneViewport(page);

      // act
      await programBuilder.openLatestCheckInFormByKeyboard();

      // assert
      await formPanel.expectOverDraftWithFocus();
      await formPanel.expectForm({ sentMoment, ...READ_ENTRIES });
      await expectNoHorizontalScroll(page);

      // act
      await formPanel.openPhotoByKeyboard(photo.name);

      // assert
      await formPanel.expectPhotoAbovePanel(photo.name);

      // act
      await formPanel.closePhotoByKeyboard(photo.name);

      // assert
      await formPanel.downloadByKeyboard(pdfName);

      // act
      await formPanel.closeByKeyboard();

      // assert
      await programBuilder.expectDraftActionsFocused();
    },
  );

  test(
    "the coach reads it beside a draft she has just changed, with its photo and PDF, keeps the change after a reload, and the form is no longer new",
    { tag: "@completeness" },
    async ({ coachClient, coachProgramPage, page, programBuilder }) => {
      // arrange
      const formPanel = new LatestCheckInFormPanel(page);
      const [sentDay] = sentMoment.split(" at ");
      await coachClient.open(client.clientId);
      await coachClient.expectCheckInFormNew(sentDay);
      await coachProgramPage.open(client.clientId);
      await coachProgramPage.startNewVersion();
      await programBuilder.openTexts();
      await programBuilder.openTextsSection("Overview");

      // act
      await programBuilder.writeText(CHANGE_NOTE_FIELD, CHANGE_NOTE);
      await programBuilder.toggleLatestCheckInForm();

      // assert
      await formPanel.expectBesideDraft();
      await formPanel.expectForm({ sentMoment, ...READ_ENTRIES });

      // act
      await formPanel.openPhotoByKeyboard(photo.name);

      // assert
      await formPanel.expectPhotoAbovePanel(photo.name);

      // act
      await formPanel.closePhotoByKeyboard(photo.name);

      // assert
      await formPanel.downloadByKeyboard(pdfName);

      // act
      await programBuilder.toggleLatestCheckInForm();

      // assert
      await formPanel.expectClosed();
      await programBuilder.expectText(CHANGE_NOTE_FIELD, CHANGE_NOTE);
      await programBuilder.expectSaved();

      // act
      await page.reload();

      // assert
      await programBuilder.expectText(CHANGE_NOTE_FIELD, CHANGE_NOTE);

      // act
      await coachClient.open(client.clientId);

      // assert
      await coachClient.expectCheckInFormNotNew(sentDay);
    },
  );
});

test(
  "the coach is told beside the draft that the client has not sent a check-in form yet",
  { tag: "@completeness" },
  async ({ coachProgramPage, page, programBuilder }) => {
    // arrange
    const formPanel = new LatestCheckInFormPanel(page);
    await coachProgramPage.open(client.clientId);
    await coachProgramPage.startNewVersion();
    await programBuilder.openOverview();

    // act
    await programBuilder.toggleLatestCheckInForm();

    // assert
    await formPanel.expectBesideDraft();
    await formPanel.expectNoneSent();
  },
);
