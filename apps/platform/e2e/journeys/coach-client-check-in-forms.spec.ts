import { expect } from "@playwright/test";

import {
  ClientCheckInFormPage,
  type CheckInFormEntries,
} from "../support/client-check-in-form-page";
import { sentMomentOf } from "../support/client-sent-check-in-forms-page";
import {
  CoachCheckInFormPage,
  type ReadCheckInForm,
} from "../support/coach-check-in-form-page";
import { emailTo } from "../support/email-capture";
import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import { dayMonthOf, nextMiddayUtcFrom } from "../support/pinned-days";
import { samplePhotoOf } from "../support/sample-photos";
import { mealPlanPdf } from "../support/sample-resources";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import type { SubmittedClient } from "../support/submitted-clients";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const COACH_TIME_ZONE = "Europe/Bucharest";
const DAYS_UNTIL_DUE = 14;
const UNBROKEN_WORD = "Wonderful".repeat(14).slice(0, 120);

const ENTRIES = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: "3",
  wentWell: UNBROKEN_WORD,
  wasHard: "The last set of squats.",
  pain: { where: "Left knee", when: "Going down stairs" },
  nutritionEase: 2,
} satisfies Partial<CheckInFormEntries>;

const READ_ENTRIES = {
  ratings: {
    Overall: ENTRIES.overallFeeling,
    Energy: ENTRIES.energy,
    Sleep: ENTRIES.sleep,
    "Nutrition ease": ENTRIES.nutritionEase,
  },
  answers: {
    "Sessions done": ENTRIES.sessionsDone,
    "What went well?": ENTRIES.wentWell,
    "What was hard or did not work?": ENTRIES.wasHard,
    "Any pain or discomfort?": "Yes",
    "Where do you feel it?": ENTRIES.pain.where,
    "When do you feel it?": ENTRIES.pain.when,
    "Comment on nutrition": "Not answered",
    "Anything else for your coach?": "Not answered",
  },
} satisfies Pick<ReadCheckInForm, "ratings" | "answers">;

const FORM_SENT_WITH_PAIN = "Check-in form sent, pain reported";

test.use({ timezoneId: COACH_TIME_ZONE });

let client: SubmittedClient;
let sentAt = new Date(0);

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
    client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    sentAt = nextMiddayUtcFrom(wallClock.read());
    serverClock.moveTo(sentAt);
    await programSeed.publishedFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
  },
);

test(
  "the coach opens a client's check-in form from her page by keyboard on a phone, reads it with its log pages, and is told when the next is due",
  { tag: "@completeness" },
  async ({
    clientProgram,
    coachClient,
    page,
    publicNav,
    serverClock,
    signInAsCoach,
  }) => {
    // arrange
    const clientForm = new ClientCheckInFormPage(page);
    const coachForm = new CoachCheckInFormPage(page);
    const photo = samplePhotoOf("front");
    const pdf = await mealPlanPdf();
    const sentMoment = sentMomentOf(sentAt, COACH_TIME_ZONE);
    const [sentDay] = sentMoment.split(" at ");
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await clientForm.expectOpen();
    await clientForm.fillInByKeyboard(ENTRIES);
    await clientForm.addLogPages([photo, pdf]);
    await expect(clientForm.logPage(photo.name)).toContainText("Added");
    await expect(clientForm.logPage(pdf.name)).toContainText("Added");
    await clientForm.sendByKeyboard();
    await clientForm.expectConfirmation();
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signInAsCoach();
    await setPhoneViewport(page);

    // act
    await coachClient.open(client.clientId);

    // assert
    await coachClient.expectSentCheckInForms([sentDay]);
    await coachClient.expectNoCheckInFormDue();
    await expectNoHorizontalScroll(page);

    // act
    await coachClient.openCheckInFormByKeyboard(sentDay);

    // assert
    await coachForm.expectForm({
      clientId: client.clientId,
      clientName: client.fullName,
      sentMoment,
      ...READ_ENTRIES,
      files: [photo.name, pdf.name],
    });
    await expectNoHorizontalScroll(page);

    // act
    await coachForm.openPhotoByKeyboard(photo.name);

    // assert
    await coachForm.expectPhotoFullScreen(photo.name);

    // act
    await coachForm.closePhotoByKeyboard(photo.name);

    // assert
    await coachForm.expectDownload(photo.name, "front.jpg");
    await coachForm.expectDownload(pdf.name, pdf.name);

    // act
    const dueAt = daysAfter(sentAt, DAYS_UNTIL_DUE);
    serverClock.moveTo(dueAt);
    await coachForm.goBackToClient(client.fullName);

    // assert
    await coachClient.expectOpen(client.clientId);
    await coachClient.expectCheckInFormDueSince(dayMonthOf(dueAt));
    await coachClient.expectSentCheckInForms([sentDay]);
  },
);

test(
  "the coach is told when a client sends a check-in form and opens it from her bell",
  { tag: "@completeness" },
  async ({
    clientProgram,
    coachDashboard,
    coachNotificationEmail,
    notificationBell,
    notificationRecords,
    page,
    publicNav,
    signInAsCoach,
  }) => {
    // arrange
    const clientForm = new ClientCheckInFormPage(page);
    const coachForm = new CoachCheckInFormPage(page);
    const sentLine = `${client.fullName} sent her check-in form.`;
    await notificationRecords.markCoachNotificationsRead();
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await clientForm.expectOpen();
    await clientForm.fillInByKeyboard(ENTRIES);

    // act
    await clientForm.sendByKeyboard();
    await clientForm.expectConfirmation();

    // assert
    const email = await emailTo(
      coachNotificationEmail,
      `${client.fullName} sent her check-in form`,
    );
    for (const body of [email.text, email.html]) {
      expect(body).toContain("She reported pain or discomfort.");
      expect(body).not.toContain(ENTRIES.pain.where);
      expect(body).not.toContain(ENTRIES.pain.when);
    }

    // act
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signInAsCoach();
    await coachDashboard.open();

    // assert
    await notificationBell.expectUnread(1);

    // act
    await notificationBell.open();

    // assert
    await notificationBell.expectRowUnread(FORM_SENT_WITH_PAIN, sentLine);

    // act
    await notificationBell.openRow(FORM_SENT_WITH_PAIN, sentLine);

    // assert
    await coachForm.expectForm({
      clientId: client.clientId,
      clientName: client.fullName,
      sentMoment: sentMomentOf(sentAt, COACH_TIME_ZONE),
      ...READ_ENTRIES,
      files: [],
    });
    await notificationBell.expectUnread(0);

    // act
    await notificationBell.open();

    // assert
    await notificationBell.expectRowRead(FORM_SENT_WITH_PAIN, sentLine);
  },
);
