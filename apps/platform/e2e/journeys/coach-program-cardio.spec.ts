import { CoachProgramPage } from "../support/coach-program-page";
import { test } from "../support/fixtures";
import {
  CARDIO_EXERCISE,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const FIRST_BLOCK_SESSIONS = [
  { name: "Full Body A", mainLift: "Back squat" },
  { name: "Full Body B", mainLift: "Front squat" },
  { name: "Full Body C", mainLift: "Goblet squat" },
] as const;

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
    coachClient,
    exerciseLibrary,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionCoach,
    provisionSubmittedClient,
    sessionCard,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    const programPage = new CoachProgramPage(page);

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
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(1, "Foundation");

    // act
    for (const { name, mainLift } of FIRST_BLOCK_SESSIONS) {
      await programBuilder.openStrengthDay(name);
      await sessionCard.openLibraryFor("A · Main lift");
      await libraryPanel.add(mainLift);
      await sessionCard.expectCardLabels([`A ${mainLift}`]);
    }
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
    await libraryPanel.dragOnto(
      INTERVALS_EXERCISE,
      programBuilder.segmentCard(3),
    );

    // assert
    await programBuilder.expectIntervalExercises(3, [
      CARDIO_EXERCISE.name,
      INTERVALS_EXERCISE,
    ]);

    // act
    await libraryPanel.dragOnto(STEADY_EXERCISE, programBuilder.segmentCard(1));

    // assert
    await programBuilder.expectSteadyExercise(1, STEADY_EXERCISE);
    await programBuilder.expectSegmentMinutes(1, 5);

    // act
    await libraryPanel.dragOnto(
      SESSION_EXERCISE,
      programBuilder.segmentsHeading,
    );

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
    await programPage.expectOpenFor(client.clientId);

    // act
    await programPage.openDay("Saturday");

    // assert
    await programPage.expectIntervalsSegmentShown({
      rounds: 6,
      exercises: [CARDIO_EXERCISE.name, INTERVALS_EXERCISE],
    });
  },
);
