import { expect } from "@playwright/test";

import { CLIENT_PROGRAM_PATH } from "~/bounded-contexts/programs/training-programs/public/paths";

import { emailTo, linkIn } from "../support/email-capture";
import { test } from "../support/fixtures";
import { daysAfter } from "../support/paid-clients";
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

test(
  "the coach starts version 2 of a plan under way, changes the block ahead and publishes it, and the client reads both versions",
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
    await clientProgram.expectVersionsListed([2, 1]);

    // act
    await setPhoneViewport(page);

    // assert
    await expectNoHorizontalScroll(page);
  },
);
