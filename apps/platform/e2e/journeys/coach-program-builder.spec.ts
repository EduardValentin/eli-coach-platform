import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import {
  nextMiddayUtcFrom,
  oldFirstFormMondayOf,
  shortDayMonthOf,
} from "../support/pinned-days";
import {
  DAYS_PER_WEEK,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 240_000;
const OLD_FIRST_FORM_WEEK = 3;

test(
  "the coach reshapes a plan, reloads and finds it as she left it",
  { tag: "@critical" },
  async ({
    coachClient,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);

    // act
    await programBuilder.moveBlockUpByKeyboard("Hypertrophy");
    await programBuilder.addProposedBlock();
    await programBuilder.expectOnBlock(4, "Hypertrophy");
    await programBuilder.closeExerciseLibrary();
    await programBuilder.chooseTrainingDays("4 days");
    await programBuilder.makeRestDay("Monday");
    await programBuilder.expectSaved();
    await page.reload();

    // assert
    await programBuilder.expectOnBlock(4, "Hypertrophy");
    await programBuilder.closeExerciseLibrary();
    await programBuilder.expectTrainingDays("4 days");
    await programBuilder.expectDay("Monday", "Rest");

    // act
    await programBuilder.openOverview();

    // assert
    await programBuilder.expectPlan([
      { type: "Hypertrophy", weeks: "6" },
      { type: "Foundation", weeks: "4" },
      { type: "Deload", weeks: "1" },
      { type: "Hypertrophy", weeks: "4" },
    ]);

    // act
    await programBuilder.goBackToClient(client.fullName);
    await coachClient.continueDraft();

    // assert
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
  },
);

test(
  "in the week the old rule gave the client her first check-in form day, the plan overview of a new version shows no form-day marker, key or next form day",
  { tag: "@completeness" },
  async ({
    coachProgramPage,
    exerciseRequests,
    page,
    programBuilder,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    serverClock,
    signInAsCoach,
    wallClock,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    const publishedAt = nextMiddayUtcFrom(wallClock.read());
    serverClock.moveTo(publishedAt);
    await programSeed.everyBlockPublishedFor(client.clientId);
    serverClock.moveTo(oldFirstFormMondayOf(publishedAt));
    await setTallDesktopViewport(page);
    await coachProgramPage.open(client.clientId);
    await coachProgramPage.startNewVersion();

    // act
    await programBuilder.openOverview();

    // assert
    const weekStarts = daysAfter(
      publishedAt,
      (OLD_FIRST_FORM_WEEK - 1) * DAYS_PER_WEEK,
    );
    const weekEnds = daysAfter(weekStarts, DAYS_PER_WEEK - 1);
    await programBuilder.expectTimelineWeek(
      `Week ${OLD_FIRST_FORM_WEEK} of 11, ${shortDayMonthOf(weekStarts)} to ${shortDayMonthOf(weekEnds)}, Foundation week ${OLD_FIRST_FORM_WEEK} of 4, this week, open block`,
    );
    await programBuilder.expectNoCheckInFormDay();
  },
);
