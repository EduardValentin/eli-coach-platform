import { test } from "../support/fixtures";
import {
  CARDIO_EXERCISE,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const INTERVALS_EXERCISE = "Treadmill run";
const STEADY_EXERCISE = "Versaclimber";
const SESSION_EXERCISE = "Zone 2 jog";

const CARDIO_LIBRARY = [
  CARDIO_EXERCISE,
  ...[INTERVALS_EXERCISE, STEADY_EXERCISE, SESSION_EXERCISE].map((name) => ({
    ...CARDIO_EXERCISE,
    name,
  })),
];

test(
  "the coach builds an intervals cardio day, drags exercises onto it, reloads, publishes, and reads it on the program page",
  { tag: "@completeness" },
  async ({
    coachProgramPage,
    exerciseLibrary,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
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
      ...CARDIO_LIBRARY,
    ]);
    await programSeed.filledDraftFor(client.clientId);
    await programBuilder.open(client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(1, "Foundation");

    // act
    await programBuilder.chooseDayKind("Saturday", "Cardio");
    await programBuilder.openCardioDay("Saturday");
    await programBuilder.chooseCardioPreset("Intervals");

    // assert
    await programBuilder.expectCardioSessionMinutes("Intervals", "26 min");
    await programBuilder.expectDaySpoken("Saturday", "Intervals 26 min");

    // act
    await programBuilder.changeRounds(2, 6);
    await programBuilder.dragSegmentBefore(3, 1);

    // assert
    await programBuilder.expectSegmentKinds(["Steady", "Steady", "Intervals"]);
    await programBuilder.expectCardioSessionMinutes("Intervals", "22 min");

    // act
    await libraryPanel.chooseType("Cardio");
    await programBuilder.dragFromLibraryOntoSegment(INTERVALS_EXERCISE, 3);

    // assert
    await programBuilder.expectIntervalExercises(3, [
      CARDIO_EXERCISE.name,
      INTERVALS_EXERCISE,
    ]);

    // act
    await programBuilder.dragFromLibraryOntoSegment(STEADY_EXERCISE, 1);

    // assert
    await programBuilder.expectSteadyExercise(1, STEADY_EXERCISE);
    await programBuilder.expectSegmentMinutes(1, 5);

    // act
    await programBuilder.dragFromLibraryOntoSegments(SESSION_EXERCISE);

    // assert
    await programBuilder.expectSegmentKinds([
      "Steady",
      "Steady",
      "Intervals",
      "Steady",
    ]);
    await programBuilder.expectSteadyExercise(4, SESSION_EXERCISE);
    await programBuilder.expectSaved();

    // act
    await page.reload();
    await programBuilder.openBlockFromSections(1, "Foundation");
    await programBuilder.openCardioDay("Saturday");

    // assert
    await programBuilder.expectSegmentKinds([
      "Steady",
      "Steady",
      "Intervals",
      "Steady",
    ]);
    await programBuilder.expectSteadyExercise(1, STEADY_EXERCISE);
    await programBuilder.expectIntervalExercises(3, [
      CARDIO_EXERCISE.name,
      INTERVALS_EXERCISE,
    ]);

    // act
    await exerciseLibrary.open();
    await exerciseLibrary.search(INTERVALS_EXERCISE);

    // assert
    await exerciseLibrary.expectDeleteHeldBack(
      INTERVALS_EXERCISE,
      "Used in 1 program",
    );

    // act
    await programBuilder.open(client.clientId);
    await programBuilder.openPublishDialog();
    await programBuilder.publish("Publish anyway");

    // assert
    await coachProgramPage.expectOpenFor(client.clientId);

    // act
    await coachProgramPage.openDay("sat");

    // assert
    await coachProgramPage.expectIntervalsSegmentShown({
      rounds: 6,
      exercises: [CARDIO_EXERCISE.name, INTERVALS_EXERCISE],
    });
  },
);
