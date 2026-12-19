import { expect } from "@playwright/test";

import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
  ownProgramDocumentPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";

import { ClientCheckInFormPage } from "../support/client-check-in-form-page";
import { emailTo, linkIn } from "../support/email-capture";
import { test } from "../support/fixtures";
import {
  nextMiddayUtcFrom,
  oldFirstFormMondayOf,
  weekdayDayMonthOf,
} from "../support/pinned-days";
import {
  FIRST_BLOCK_SESSIONS,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
} from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setDesktopViewport,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const WEEKS_IN_PLAN = 11;
const OLD_FIRST_FORM_WEEK = 3;

const READY = "Your program is ready";
const READY_LINE = "Eli published your program.";
const CLIENT_TAB_LINKS = ["Dashboard", "Program", "Check-ins", "Profile"];
const BACK_TO_PROGRAM = "Back to your program";

const [MONDAY_SESSION] = FIRST_BLOCK_SESSIONS;
const MAIN_LIFTS: ReadonlySet<string> = new Set(
  FIRST_BLOCK_SESSIONS.map(({ mainLift }) => mainLift),
);

test(
  "the coach publishes her first version, and the client hears of it by email and in her bell, reads her week, plays an exercise's video, and prints her document and follows its exercise link",
  { tag: "@critical" },
  async ({
    appUrl,
    clientDashboard,
    clientPortalShell,
    clientProgram,
    exerciseRequests,
    exerciseVideoSamples,
    notificationBell,
    page,
    programDocument,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    signIn,
    signInAsCoach,
    testEmail,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    for (const exercise of SESSION_LIBRARY) {
      if (MAIN_LIFTS.has(exercise.name)) {
        await exerciseRequests.createWithVideoAccepted(
          exercise,
          exerciseVideoSamples.landscape,
        );
      } else {
        await exerciseRequests.createAccepted(exercise);
      }
    }
    await exerciseRequests.createManyAccepted(WARM_UP_LIBRARY);

    // act
    await programSeed.publishedWithSessionHeldFor(
      client.clientId,
      MONDAY_SESSION.name,
    );

    // assert
    const email = await emailTo(testEmail, READY);
    expect(new URL(linkIn(email, /\/client\/program/)).pathname).toBe(
      CLIENT_PROGRAM_PATH,
    );

    // act
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientDashboard.open();

    // assert
    await notificationBell.expectUnread(1);

    // act
    await notificationBell.open();

    // assert
    await notificationBell.expectRowUnread(READY, READY_LINE);

    // act
    await notificationBell.openRow(READY, READY_LINE);

    // assert
    await clientProgram.expectOpen();
    await clientProgram.expectWeekCard(1, WEEKS_IN_PLAN);
    await notificationBell.expectUnread(0);

    // act
    await notificationBell.open();

    // assert
    await notificationBell.expectRowRead(READY, READY_LINE);

    // act
    await notificationBell.closeWithEscape();
    await clientProgram.chooseDay({
      weekday: MONDAY_SESSION.weekday,
      session: MONDAY_SESSION.name,
    });
    await clientProgram.openExerciseDetail(MONDAY_SESSION.mainLift);

    // assert
    await clientProgram.expectVideoPlays(MONDAY_SESSION.mainLift);

    // act
    await clientProgram.closeExerciseDetail();
    await setPhoneViewport(page);

    // assert
    await clientPortalShell.expectTabLinks(CLIENT_TAB_LINKS);
    await expectNoHorizontalScroll(page);

    // act
    await clientProgram.openDocument();

    // assert
    await programDocument.expectOpenAt(ownProgramDocumentPath());
    await programDocument.expectSameDatesIn("Pacific/Auckland");
    await expectNoHorizontalScroll(page);
    await programDocument.expectRepeatedDayPointsBack(MONDAY_SESSION.name);

    // act
    await page.emulateMedia({ media: "print" });

    // assert
    await programDocument.expectPrintHidesPageControls(BACK_TO_PROGRAM);
    await programDocument.expectRepeatedDayPrintsItsSets(MONDAY_SESSION.name);
    await programDocument.expectEveryDayPageStartsAPrintedPage();

    // act
    await page.emulateMedia({ media: "screen" });
    const exerciseAddress = await programDocument.exerciseLinkAddress(
      MONDAY_SESSION.mainLift,
    );
    const printStylesheet = await programDocument.printStylesheetAddress();

    // assert
    const exerciseId = exerciseAddress.split("/").pop() ?? "";
    expect(exerciseAddress).toBe(`${appUrl}${ownExercisePath(exerciseId)}`);

    // act
    await programDocument.goBackBy(BACK_TO_PROGRAM);

    // assert
    await clientProgram.expectOpen();
    await programDocument.expectNoPrintStylesheet(printStylesheet);

    // act
    await clientProgram.openExercisePage(
      new URL(exerciseAddress).pathname,
      MONDAY_SESSION.mainLift,
    );

    // assert
    await clientProgram.expectVideoPlays(MONDAY_SESSION.mainLift);
  },
);

test(
  "in the week the old rule gave her first check-in form day, her program marks no day and names no form day on a phone and a desktop, and her check-in form still opens",
  { tag: "@completeness" },
  async ({
    clientProgram,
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

    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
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
    await programSeed.publishedFor(client.clientId);
    const oldFormMonday = oldFirstFormMondayOf(publishedAt);
    serverClock.moveTo(oldFormMonday);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await setPhoneViewport(page);

    // act
    await clientProgram.open();

    // assert
    await clientProgram.expectWeekCard(OLD_FIRST_FORM_WEEK, WEEKS_IN_PLAN);
    await clientProgram.expectToday(
      weekdayDayMonthOf(oldFormMonday),
      MONDAY_SESSION.name,
    );
    await clientProgram.expectNoCheckInFormDay();
    await expectNoHorizontalScroll(page);

    // act
    await setDesktopViewport(page);

    // assert
    await clientProgram.expectToday(
      weekdayDayMonthOf(oldFormMonday),
      MONDAY_SESSION.name,
    );
    await clientProgram.expectNoCheckInFormDay();

    // act
    await clientProgram.openCheckInFormByKeyboard();

    // assert
    await checkInForm.expectOpen();
  },
);
