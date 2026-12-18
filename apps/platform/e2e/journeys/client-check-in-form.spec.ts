import {
  ClientCheckInFormPage,
  nextPlanWeekDayOf,
  sentReasonUntil,
  type CheckInFormEntries,
} from "../support/client-check-in-form-page";
import { test } from "../support/fixtures";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setDesktopViewport,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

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

const MIDDAY_UTC_HOUR = 12;

let publishedAt = new Date(0);

function nextMiddayUtcFrom(instant: Date): Date {
  const midday = new Date(instant);
  midday.setUTCHours(MIDDAY_UTC_HOUR, 0, 0, 0);
  if (midday < instant) midday.setUTCDate(midday.getUTCDate() + 1);

  return midday;
}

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
