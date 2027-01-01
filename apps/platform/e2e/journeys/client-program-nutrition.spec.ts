import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import { nextMiddayUtcFrom, weekdayDayMonthOf } from "../support/pinned-days";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setDesktopViewport,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

const TARGETS = { kcal: "2,140", protein: "161", carb: "214", fat: "71" };
const LUTEAL_TARGETS = {
  kcal: "2,340",
  protein: "176",
  carb: "234",
  fat: "78",
};
// The seeded client is on day 11 or 12 of her 29-day cycle when the program is
// published, so a week later she is past day 16, where the luteal phase starts.
const DAYS_TO_LUTEAL = 7;
const BREAKFAST = "08:00 Breakfast 389 kcal Skyr bowl 5 min Banana 120 g";
const OTHER_BREAKFAST =
  "08:00 Breakfast 293 kcal Boiled eggs 10 min Banana 120 g";
const LUNCH = "12:30 Lunch 366 kcal Rice pilaf 20 min Apple 150 g";
const NOTES = "Have your skyr an hour before your session.";

test.beforeEach(
  async ({ exerciseRequests, page, provisionCoach, signInAsCoach }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    await provisionCoach();
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
  },
);

test(
  "the client reads the day's targets, meals and her coach's notes in Nutrition, keeps the view and the day through a reload, and goes back to Training",
  { tag: "@critical" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();

    // act
    await clientProgram.nutrition.choose("Nutrition");

    // assert
    await clientProgram.nutrition.expectTargets("Today", TARGETS);
    await clientProgram.nutrition.expectMeals("Today", [BREAKFAST, LUNCH]);
    await clientProgram.nutrition.expectNotesOnce(NOTES);

    // act
    await clientProgram.chooseNextWeek(2, WEEKS_IN_PLAN);
    await clientProgram.chooseDay({ weekday: "sat", session: "Rest" });
    await page.reload();

    // assert
    await clientProgram.expectWeekCard(2, WEEKS_IN_PLAN);
    await clientProgram.expectDayChosen("sat");
    await clientProgram.nutrition.expectShown("Nutrition");
    await clientProgram.nutrition.expectMeals("Saturday", [BREAKFAST, LUNCH]);

    // act
    await clientProgram.nutrition.choose("Training");

    // assert
    await clientProgram.expectRestDayShown();
    await clientProgram.nutrition.expectNoNotes(NOTES);
  },
);

test(
  "the client reaches the switch by keyboard on a phone and a desktop, and each shows the day's card and the notes once",
  { tag: "@completeness" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();

    for (const setViewport of [setPhoneViewport, setDesktopViewport]) {
      // arrange
      await setViewport(page);
      await clientProgram.open();

      // act
      await clientProgram.nutrition.moveByKeyboard({
        from: "Training",
        to: "Nutrition",
      });

      // assert
      await clientProgram.nutrition.expectTargets("Today", TARGETS);
      await clientProgram.nutrition.expectMeals("Today", [BREAKFAST, LUNCH]);
      await clientProgram.nutrition.expectNotesOnce(NOTES);
      await expectNoHorizontalScroll(page);
    }
  },
);

test(
  "the coach reads the same Nutrition view on the client's program page",
  { tag: "@completeness" },
  async ({ coachProgramPage, programSeed, provisionSubmittedClient }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedWithNutritionFor(client.clientId);
    await coachProgramPage.open(client.clientId);

    // act
    await coachProgramPage.nutrition.choose("Nutrition");

    // assert
    await coachProgramPage.nutrition.expectTargets("Today", TARGETS);
    await coachProgramPage.nutrition.expectMeals("Today", [BREAKFAST, LUNCH]);
    await coachProgramPage.nutrition.expectNotesOnce(NOTES);
  },
);

test(
  "the day after her first version, a second with another Breakfast shows today, and yesterday keeps the first Breakfast",
  { tag: "@completeness" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    serverClock,
    signIn,
    wallClock,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    const firstPublishedAt = nextMiddayUtcFrom(wallClock.read());
    const yesterday = weekdayDayMonthOf(firstPublishedAt);
    const [yesterdayWeekday] = yesterday.split(" ");
    serverClock.moveTo(firstPublishedAt);
    await programSeed.publishedWithNutritionFor(client.clientId);
    serverClock.moveTo(daysAfter(firstPublishedAt, 1));
    await programSeed.nextVersionPublishedWithOtherBreakfastFor(
      client.clientId,
    );
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();

    // act
    await clientProgram.nutrition.choose("Nutrition");

    // assert
    await clientProgram.nutrition.expectMeals("Today", [
      OTHER_BREAKFAST,
      LUNCH,
    ]);

    // act
    await clientProgram.chooseDate(yesterday);

    // assert
    await clientProgram.nutrition.expectMeals(yesterdayWeekday, [
      BREAKFAST,
      LUNCH,
    ]);
  },
);

test(
  "the same page a week apart names her cycle phase on each date, with more calories in the luteal phase",
  { tag: "@completeness" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    serverClock,
    signIn,
    wallClock,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    const publishedAt = nextMiddayUtcFrom(wallClock.testStartedAt);
    serverClock.moveTo(publishedAt);
    await programSeed.publishedWithNutritionFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();

    // act
    await clientProgram.nutrition.choose("Nutrition");

    // assert
    await clientProgram.nutrition.expectPhase("Today", "follicular");
    await clientProgram.nutrition.expectTargets("Today", TARGETS);

    // act
    serverClock.moveTo(daysAfter(publishedAt, DAYS_TO_LUTEAL));
    await page.reload();

    // assert
    await clientProgram.expectWeekCard(2, WEEKS_IN_PLAN);
    await clientProgram.nutrition.expectPhase("Today", "luteal");
    await clientProgram.nutrition.expectTargets("Today", LUTEAL_TARGETS);
  },
);

test(
  "a program published without nutrition has no Nutrition tab",
  { tag: "@completeness" },
  async ({
    clientProgram,
    page,
    programSeed,
    provisionSubmittedClient,
    publicNav,
    signIn,
  }) => {
    // arrange
    const client = await provisionSubmittedClient("immediate", "approved");
    await programSeed.publishedFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();

    // act
    await clientProgram.open();

    // assert
    await clientProgram.expectWeekCard(1, WEEKS_IN_PLAN);
    await clientProgram.nutrition.expectNoSwitch();
  },
);
