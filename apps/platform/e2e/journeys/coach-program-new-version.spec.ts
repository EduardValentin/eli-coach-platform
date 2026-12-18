import { expect } from "@playwright/test";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { ClientProgramPage } from "../support/client-program-page";
import { emailTo, linkIn } from "../support/email-capture";
import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
import { viewFrom } from "../support/second-view";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
  setTallDesktopViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

// Foundation's four weeks have ended; she is in week 2 of Hypertrophy.
const DAYS_ON = 35;
const UPDATED = "Eli updated your program";
const DELOAD_SESSION = "Full Body A";
const DELOAD_LIFT = "Back squat";
const UNBROKEN_TOKEN = "Squats".repeat(25);
const CHANGE_NOTE = `Squats moved to Friday, see ${UNBROKEN_TOKEN}`;
const CHANGE_NOTE_FIELD = "What changed and why";
const OTHER_DEVICE_TIME_ZONE = "UTC";

test(
  "the coach starts version 2 of a plan under way, changes the block ahead and publishes it, and the client reads both versions",
  { tag: "@critical" },
  async ({
    appUrl,
    browser,
    clientProgram,
    coachProgramPage,
    exerciseRequests,
    page,
    programBuilder,
    programSeed,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    serverClock,
    sessionCard,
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
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    const { publishedBy } = await programSeed.everyBlockPublishedFor(
      client.clientId,
    );
    serverClock.moveTo(daysAfter(new Date(publishedBy), DAYS_ON));
    await setTallDesktopViewport(page);
    await coachProgramPage.open(client.clientId);

    // act
    await coachProgramPage.startNewVersion();

    // assert
    await programBuilder.expectOnBlock(2, "Hypertrophy");
    await programBuilder.expectBlockEndedInSections(1, "Foundation");

    // act
    await programBuilder.openBlockFromSections(1, "Foundation");

    // assert
    await programBuilder.expectEndedBlockReadOnly(client.firstName);

    // act
    await programBuilder.openBlockFromSections(3, "Deload");
    await setPhoneViewport(page);

    // assert
    await expectNoHorizontalScroll(page);

    // act
    await setTallDesktopViewport(page);
    await programBuilder.openStrengthDay(DELOAD_SESSION);
    await sessionCard.openDetails(DELOAD_LIFT);
    await programBuilder.chooseOption("Last set", "Drop set");
    await programBuilder.expectSaved();
    await programBuilder.openTexts();
    await programBuilder.openTextsSection("Overview");
    await programBuilder.writeText(CHANGE_NOTE_FIELD, CHANGE_NOTE);
    await programBuilder.finishText(CHANGE_NOTE_FIELD);
    await programBuilder.expectSaved();
    await programBuilder.openPublishDialog();
    await programBuilder.publishAsOffered();

    // assert
    await coachProgramPage.expectPublishedToast(2);
    await coachProgramPage.expectOpenFor(client.clientId);
    await coachProgramPage.expectCurrentVersion(2);
    await coachProgramPage.expectVersions([
      { version: 2, status: "Published" },
      { version: 1, status: "Superseded" },
    ]);
    await coachProgramPage.expectNewVersionOffered();
    await coachProgramPage.expectVersionNote(2, CHANGE_NOTE);
    await coachProgramPage.expectNoWhatChangedNotice();
    const email = await emailTo(testEmail, UPDATED);
    expect(new URL(linkIn(email, /\/client\/program/)).pathname).toBe(
      CLIENT_PROGRAM_PATH,
    );

    // act
    await setPhoneViewport(page);

    // assert
    await expectNoHorizontalScroll(page);

    // act
    await setTallDesktopViewport(page);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
    await clientProgram.open();

    // assert
    await clientProgram.expectWhatChanged(CHANGE_NOTE);

    // act
    await setPhoneViewport(page);

    // assert
    await expectNoHorizontalScroll(page);
    await clientProgram.expectWhatChangedFits();

    // act
    await setTallDesktopViewport(page);
    const other = await viewFrom(page, {
      browser,
      appUrl,
      timeZone: OTHER_DEVICE_TIME_ZONE,
      path: CLIENT_PROGRAM_PATH,
    });
    const otherProgram = new ClientProgramPage(other);

    // assert
    await otherProgram.expectWhatChanged(CHANGE_NOTE);

    // act
    await clientProgram.dismissWhatChangedByKeyboard();

    // assert
    await clientProgram.expectNoWhatChanged();
    await clientProgram.expectProgramHeadingFocused();
    await otherProgram.expectWhatChanged(CHANGE_NOTE);

    // act
    await other.reload();

    // assert
    await otherProgram.expectNoWhatChanged();

    // act
    await page.reload();

    // assert
    await clientProgram.expectNoWhatChanged();
    await clientProgram.expectVersionNote(2, CHANGE_NOTE);
    await clientProgram.expectVersionsListed([2, 1]);

    // act
    await other.context().close();
    await setPhoneViewport(page);

    // assert
    await expectNoHorizontalScroll(page);
    await clientProgram.expectVersionNoteFits(2);
  },
);
