import { test } from "../support/fixtures";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 180_000;
const LEAN_CUT = {
  name: "Lean cut",
  weight: "10",
  height: "6",
  age: "0",
  constant: "-150",
};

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
  "the coach saves her own formula, uses it and finds it after a reload",
  { tag: "@critical" },
  async ({ coachDailyTargets, page, programBuilder }) => {
    // act
    await coachDailyTargets.fillNewFormula(LEAN_CUT);

    // assert
    await coachDailyTargets.expectPreview("1,501 kcal");

    // act
    await coachDailyTargets.saveAndUse();
    await programBuilder.expectSaved();
    await page.reload();
    await coachDailyTargets.openFromSections();

    // assert
    await coachDailyTargets.expectChosen("Lean cut");
    await coachDailyTargets.expectRestingRate("1,501 kcal");
  },
);

test(
  "a changed or deleted formula leaves the draft's numbers until she chooses again",
  { tag: "@completeness" },
  async ({ coachDailyTargets }) => {
    // arrange
    await coachDailyTargets.fillNewFormula(LEAN_CUT);
    await coachDailyTargets.saveAndUse();

    // act
    await coachDailyTargets.changeConstant("Lean cut", "-100");

    // assert
    await coachDailyTargets.expectNote("Changed since you chose it");
    await coachDailyTargets.expectRestingRate("1,501 kcal");

    // act
    await coachDailyTargets.choose("Lean cut");

    // assert
    await coachDailyTargets.expectRestingRate("1,551 kcal");

    // act
    await coachDailyTargets.deleteOnlyFormula("Lean cut");

    // assert
    await coachDailyTargets.expectNote("Deleted since you chose it");
    await coachDailyTargets.expectRestingRate("1,551 kcal");
  },
);

test(
  "a formula that gives zero or less for the client is refused with the reason",
  { tag: "@completeness" },
  async ({ coachDailyTargets }) => {
    // act
    await coachDailyTargets.fillNewFormula({
      ...LEAN_CUT,
      constant: "-2000",
    });

    // assert
    await coachDailyTargets.expectSaveRefused(
      "A resting rate must be above zero.",
    );
  },
);
