import { test } from "../support/fixtures";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;

test.beforeEach(
  async ({
    coachClient,
    coachDailyTargets,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await setTallDesktopViewport(page);
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await coachDailyTargets.openFromSections();
  },
);

test(
  "the coach sets calories by cycle phase, corrects the cycle, reloads and finds both",
  { tag: "@critical" },
  async ({ coachDailyTargets, page, programBuilder }) => {
    // arrange
    await coachDailyTargets.setDailyCalories("2000");

    // act
    await coachDailyTargets.changePhase("Luteal", "150");
    await coachDailyTargets.changePhase("Menstrual", "-100");
    await coachDailyTargets.openCycleDetails();
    await coachDailyTargets.typeCycleLength("20");

    // assert
    await coachDailyTargets.expectTodayIn("Luteal");

    // act
    await coachDailyTargets.submitCycleDetails();

    // assert
    await coachDailyTargets.expectCycleDetailsClosed();
    await programBuilder.expectSaved();

    // act
    await page.reload();

    // assert
    await coachDailyTargets.expectPhase("Luteal", {
      change: "+150",
      calories: "2,150",
    });
    await coachDailyTargets.expectPhase("Menstrual", {
      change: "-100",
      calories: "1,900",
    });
    await coachDailyTargets.expectPhase("Follicular", {
      change: "0",
      calories: "2,000",
    });
    await coachDailyTargets.openCycleDetails();
    await coachDailyTargets.expectCycleLength("20");
  },
);

test(
  "on a phone, a phase number and a cycle length that do not fit are explained and not saved",
  { tag: "@completeness" },
  async ({ coachDailyTargets, page, programBuilder }) => {
    // arrange
    await coachDailyTargets.setDailyCalories("2000");
    await programBuilder.expectSaved();
    await setPhoneViewport(page);

    // act
    await coachDailyTargets.changePhase("Luteal", "-2000");

    // assert
    await coachDailyTargets.expectPhaseProblem(
      "Luteal",
      "Enter a number that gives this phase 1 to 9,999 kcal.",
    );
    await expectNoHorizontalScroll(page);

    // act
    await coachDailyTargets.openCycleDetails();
    await coachDailyTargets.typeCycleLength("14");
    await coachDailyTargets.submitCycleDetails();

    // assert
    await coachDailyTargets.expectCycleDetailsProblem(
      "Enter whole days from 15 to 90.",
    );
    await expectNoHorizontalScroll(page);

    // act
    await coachDailyTargets.closeCycleDetailsByKeyboard();

    // assert
    await coachDailyTargets.expectCycleDetailsClosed();

    // act
    await page.reload();

    // assert
    await coachDailyTargets.expectPhase("Luteal", {
      change: "0",
      calories: "2,000",
    });
    await coachDailyTargets.openCycleDetails();
    await coachDailyTargets.expectCycleLength("29");
  },
);
