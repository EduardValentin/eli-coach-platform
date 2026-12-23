import {
  ClientCheckInFormPage,
  nextPlanWeekDayOf,
  sentReasonUntil,
} from "../support/client-check-in-form-page";
import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import { nextMiddayUtcFrom } from "../support/pinned-days";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import { setPhoneViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const DAYS_UNTIL_DUE = 14;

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
  "a client on a phone follows the due line on her dashboard by keyboard, sends her form, and is no longer told it is due",
  { tag: "@critical" },
  async ({ clientDashboard, clientProgram, page, serverClock }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    const dueAt = daysAfter(publishedAt, DAYS_UNTIL_DUE);
    serverClock.moveTo(dueAt);
    await setPhoneViewport(page);
    await clientDashboard.open();

    // act
    await clientDashboard.openCheckInFormByKeyboard();
    await checkInForm.expectOpen();
    await checkInForm.fillInByKeyboard({
      overallFeeling: 4,
      energy: 3,
      sleep: 5,
      sessionsDone: "3",
      wentWell: "Every session done.",
      wasHard: "The last set of squats.",
      pain: { where: "Left knee", when: "Going down stairs" },
      nutritionEase: 2,
    });
    await checkInForm.sendByKeyboard();
    await checkInForm.expectConfirmation();

    // assert
    await clientDashboard.open();
    await clientDashboard.expectNoCheckInFormDue();
    await clientProgram.open();
    await clientProgram
      .sentCheckInFormAction(
        sentReasonUntil(nextPlanWeekDayOf(dueAt)),
        checkInForm.form,
      )
      .expectBlocked();
  },
);

test(
  "nothing is due on the 13th day after day 1, and both pages say a form is due on the 14th",
  { tag: "@completeness" },
  async ({ clientDashboard, clientProgram, serverClock }) => {
    // arrange
    serverClock.moveTo(daysAfter(publishedAt, DAYS_UNTIL_DUE - 1));
    await clientDashboard.open();
    await clientDashboard.expectNoCheckInFormDue();
    await clientProgram.open();
    await clientProgram.expectCheckInFormNotDue();

    // act
    serverClock.moveTo(daysAfter(publishedAt, DAYS_UNTIL_DUE));

    // assert
    await clientDashboard.open();
    await clientDashboard.expectCheckInFormDue();
    await clientProgram.open();
    await clientProgram.expectCheckInFormDue();
  },
);
