import { test } from "../support/fixtures";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setDesktopViewport,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;

test(
  "the client opens a rest day in the next week of her program, keeps it through a reload, and reads day names only where the strip has room",
  { tag: "@completeness" },
  async ({
    clientProgram,
    exerciseRequests,
    page,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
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
    await programSeed.publishedFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();

    // act
    await clientProgram.chooseNextWeek(2, WEEKS_IN_PLAN);
    await clientProgram.chooseRestDay("sat");
    await page.reload();

    // assert
    await clientProgram.expectWeekCard(2, WEEKS_IN_PLAN);
    await clientProgram.expectRestDayShown();
    await clientProgram.expectStripNamesDay("sat");

    // act
    await setPhoneViewport(page);

    // assert
    await clientProgram.expectStripNamesNoDay("sat");
    await expectNoHorizontalScroll(page);

    // act
    await setDesktopViewport(page);

    // assert
    await clientProgram.expectStripNamesDay("sat");
  },
);
