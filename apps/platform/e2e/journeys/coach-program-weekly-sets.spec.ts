import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { test } from "../support/fixtures";
import {
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

const [MONDAY_SESSION] = FIRST_BLOCK_SESSIONS;
const MONDAY = {
  weekday: MONDAY_SESSION.weekday,
  session: MONDAY_SESSION.name,
};
const CHANGED_WEEK = 3;
const CHANGED_SET = {
  exercise: MONDAY_SESSION.mainLift,
  planWeek: CHANGED_WEEK,
  set: 1,
  weight: "60",
};
const CHANGED_WEIGHT = "60 kg";

test(
  "the coach changes one week of an exercise, publishes, and she and the client read that week with the change",
  { tag: "@critical" },
  async ({
    clientProgram,
    coachProgramPage,
    exerciseRequests,
    page,
    programBuilder,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    sessionCard,
    signIn,
    signInAsCoach,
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
    await programSeed.filledDraftFor(client.clientId);
    await programBuilder.open(client.clientId);
    await setTallDesktopViewport(page);

    // act
    await programBuilder.openBlockFromSections(1, "Foundation");
    await programBuilder.openStrengthDay(MONDAY_SESSION.name);
    await sessionCard.openSets(MONDAY_SESSION.mainLift);
    await sessionCard.openWeek(MONDAY_SESSION.mainLift, CHANGED_WEEK);
    await sessionCard.typeSetWeight(CHANGED_SET);

    // assert
    await programBuilder.expectSaved();

    // act
    await page.reload();
    await programBuilder.openBlockFromSections(1, "Foundation");
    await programBuilder.openStrengthDay(MONDAY_SESSION.name);
    await sessionCard.openSets(MONDAY_SESSION.mainLift);
    await sessionCard.openWeek(MONDAY_SESSION.mainLift, CHANGED_WEEK);

    // assert
    await sessionCard.expectSetWeight(CHANGED_SET);

    // act
    await programBuilder.closeExerciseLibrary();
    await programBuilder.makeRestDay("Tuesday");
    await programBuilder.makeRestDay("Thursday");
    await programBuilder.expectSaved();
    await programBuilder.openPublishDialog();
    await programBuilder.publish("Publish anyway");

    // assert
    await coachProgramPage.expectOpenFor(client.clientId);

    // act
    await coachProgramPage.chooseWeekFromTimeline(CHANGED_WEEK, WEEKS_IN_PLAN);
    await coachProgramPage.chooseDay(MONDAY);

    // assert
    await coachProgramPage.expectDayShown(MONDAY);
    await coachProgramPage.expectSetWeight(CHANGED_SET.set, CHANGED_WEIGHT);

    for (const week of [CHANGED_WEEK - 1, CHANGED_WEEK + 1]) {
      // act
      await coachProgramPage.chooseWeekFromTimeline(week, WEEKS_IN_PLAN);
      await coachProgramPage.chooseDay(MONDAY);

      // assert
      await coachProgramPage.expectDayShown(MONDAY);
      await coachProgramPage.expectNoSetWeight(CHANGED_WEIGHT);
    }

    // act
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await page.goto(CLIENT_PROGRAM_PATH);
    await clientProgram.expectOpen();
    await clientProgram.chooseNextWeek(CHANGED_WEEK - 1, WEEKS_IN_PLAN);
    await clientProgram.chooseDay(MONDAY);

    // assert
    await clientProgram.expectNoSetWeight(CHANGED_WEIGHT);

    // act
    await clientProgram.chooseNextWeek(CHANGED_WEEK, WEEKS_IN_PLAN);
    await clientProgram.chooseDay(MONDAY);

    // assert
    await clientProgram.expectSetWeight(CHANGED_SET.set, CHANGED_WEIGHT);
  },
);
