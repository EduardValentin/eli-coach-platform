import { expect } from "@playwright/test";

import {
  ClientCheckInFormPage,
  type CheckInFormEntries,
} from "../support/client-check-in-form-page";
import {
  ClientSentCheckInFormsPage,
  sentMomentOf,
} from "../support/client-sent-check-in-forms-page";
import { test } from "../support/fixtures";
import { nextMiddayUtcFrom } from "../support/pinned-days";
import { samplePhotoOf } from "../support/sample-photos";
import { mealPlanPdf } from "../support/sample-resources";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import {
  expectNoHorizontalScroll,
  setPhoneViewport,
} from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;
const CLIENT_TIME_ZONE = "Europe/Bucharest";
const FOUR_HOURS_FORTY_TWO_MINUTES_MS = (4 * 60 + 42) * 60 * 1000;
const UNBROKEN_WORD = "Wonderful".repeat(14).slice(0, 120);

const ENTRIES: CheckInFormEntries = {
  overallFeeling: 4,
  energy: 3,
  sleep: 5,
  sessionsDone: "3",
  wentWell: UNBROKEN_WORD,
  wasHard: "The last set of squats.",
  pain: { where: "Left knee", when: "Going down stairs" },
  nutritionEase: 2,
  nutritionComment: "Hard to reach the protein target.",
  anythingElse: "Travelling next week.",
};

const TYPED_ANSWERS = [
  ENTRIES.wentWell,
  ENTRIES.wasHard,
  ENTRIES.pain.where,
  ENTRIES.pain.when,
  ENTRIES.nutritionComment,
  ENTRIES.anythingElse,
];

test.use({ timezoneId: CLIENT_TIME_ZONE });

let publishedAt = new Date(0);

test.beforeEach(
  async ({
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
    await provisionCoach();
    const client = await provisionSubmittedClient("immediate", "approved");
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    publishedAt = nextMiddayUtcFrom(wallClock.read());
    serverClock.moveTo(publishedAt);
    await programSeed.publishedFor(client.clientId);
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signIn();
  },
);

test(
  "a client sends a check-in form with her log pages on a phone, finds it in her sent forms and reads it back by keyboard",
  { tag: "@completeness" },
  async ({ clientPortalShell, clientProgram, page, serverClock }) => {
    // arrange
    const checkInForm = new ClientCheckInFormPage(page);
    const sentForms = new ClientSentCheckInFormsPage(page);
    const photo = samplePhotoOf("front");
    const pdf = await mealPlanPdf();
    const sentAt = new Date(
      publishedAt.getTime() + FOUR_HOURS_FORTY_TWO_MINUTES_MS,
    );
    const row = sentMomentOf(sentAt, CLIENT_TIME_ZONE);
    await setPhoneViewport(page);
    serverClock.moveTo(sentAt);

    // act
    await clientProgram.open();
    await clientProgram.openCheckInFormByKeyboard();
    await checkInForm.expectOpen();
    await checkInForm.fillInByKeyboard(ENTRIES);
    await checkInForm.addLogPages([photo, pdf]);
    await expect(checkInForm.logPage(photo.name)).toContainText("Added");
    await expect(checkInForm.logPage(pdf.name)).toContainText("Added");
    await checkInForm.sendByKeyboard();

    // assert
    await checkInForm.expectConfirmation();

    // act
    await checkInForm.followSentFormsLink();

    // assert
    await sentForms.expectList([row]);
    await expectNoHorizontalScroll(page);
    await clientPortalShell.expectProgramCurrent();

    // act
    await sentForms.openRowByKeyboard(row);

    // assert
    await sentForms.expectSentForm({
      subtitle: `Sent ${row}`,
      answers: TYPED_ANSWERS,
      files: [photo.name, pdf.name],
    });
    await expectNoHorizontalScroll(page);
    await clientPortalShell.expectProgramCurrent();
    await sentForms.expectNothingStoredInBrowser(TYPED_ANSWERS);

    // act
    await sentForms.tapFileCard(photo.name);

    // assert
    await sentForms.expectViewerShows(photo.name);

    // act
    await sentForms.closeViewer();

    // assert
    await sentForms.expectDownloadByTappingItsCard(pdf.name);

    // act
    await sentForms.goBackToList();

    // assert
    await sentForms.expectList([row]);

    // act
    await clientProgram.open();
    await clientProgram.openSentFormsByKeyboard();

    // assert
    await sentForms.expectList([row]);
  },
);
