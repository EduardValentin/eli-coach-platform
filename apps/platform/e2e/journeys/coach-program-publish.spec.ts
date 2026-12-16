import { expect, type Browser, type Page } from "@playwright/test";

import { programDocumentPath } from "~/bounded-contexts/programs/training-programs/public/paths";

import { CoachProgramPage } from "../support/coach-program-page";
import { test } from "../support/fixtures";
import { escapedPattern } from "../support/locator-text";
import { expectOneH1AndNoSkippedLevels } from "../support/heading-outline";
import type { LibraryPanel } from "../support/library-panel";
import type { ProgramBuilderPage } from "../support/program-builder-page";
import type { SessionCard } from "../support/session-card";
import {
  DAYS_PER_WEEK,
  daysIntoPlanWeek,
  FIRST_BLOCK_SESSIONS,
  lastSessionOfPlanWeek,
  SESSION_LIBRARY,
  WARM_UP_LIBRARY,
  type Weekday,
} from "../support/session-library";
import { recordAnswersApproved } from "../support/submitted-clients";
import { paidThrough } from "../support/subscribed-clients";
import { readStripeSubscription } from "../support/stripe-subscriptions";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const FAR_EAST = "Pacific/Kiritimati";
const FAR_WEST = "Pacific/Pago_Pago";

const SESSIONS_WITHOUT_EXERCISES =
  "Foundation block 1 has sessions without exercises before the next check-in form";
const EMPTY_CARDIO_DAY =
  "Foundation block 1 has an empty cardio day before the next check-in form";
const DRAFT_PROBLEMS_LABEL = "2 problems to fix before publishing";
const FIRST_BLOCK = "Block 1 · Foundation";
const SECOND_BLOCK = "Block 2 · Hypertrophy";
/** Block 2's default moderate cardio falls on the Saturday after a session day, so every filled default draft carries this. */
const HARD_DAYS_WARNING =
  "Two hard days in a row without rest or easy cardio (Fri and Sat)";

function mainLiftOf(session: string): string {
  const lift = FIRST_BLOCK_SESSIONS.find(({ name }) => name === session);
  if (!lift) throw new Error(`No main lift is arranged for ${session}`);

  return lift.mainLift;
}

const PLAN_TITLE = "3 months of coaching";
const MILLISECONDS_PER_SECOND = 1_000;

const dayMonthFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
});

const WEEKS_IN_PLAN = 11;
const LAST_DAY_OFFSET = WEEKS_IN_PLAN * DAYS_PER_WEEK - 1;

type BuilderSteps = {
  libraryPanel: LibraryPanel;
  programBuilder: ProgramBuilderPage;
  sessionCard: SessionCard;
};

async function giveEverySessionOfFirstBlockAnExercise({
  libraryPanel,
  programBuilder,
  sessionCard,
}: BuilderSteps): Promise<void> {
  for (const { name, mainLift } of FIRST_BLOCK_SESSIONS) {
    await programBuilder.openStrengthDay(name);
    await sessionCard.openLibraryFor("A · Main lift");
    await libraryPanel.add(mainLift);
    await sessionCard.expectCardLabels([`A ${mainLift}`]);
  }
  await programBuilder.expectSaved();
}

async function turnCardioDaysIntoRestDays(
  programBuilder: ProgramBuilderPage,
): Promise<void> {
  await programBuilder.closeExerciseLibrary();
  await programBuilder.makeRestDay("Tuesday");
  await programBuilder.makeRestDay("Thursday");
  await programBuilder.expectSaved();
}

function dayMonthIn(instant: number, timeZone: string, daysLater = 0): string {
  const { year, month, day } = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "numeric",
      timeZone,
      year: "numeric",
    })
      .formatToParts(new Date(instant))
      .map(({ type, value }) => [type, Number(value)]),
  ) as Record<"year" | "month" | "day", number>;

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day + daysLater)));
}

function weekdayIn(instant: number, timeZone: string): Weekday {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone })
    .format(new Date(instant))
    .toLowerCase() as Weekday;
}

function dayMonthOfPlanDayIn(
  instant: number,
  timeZone: string,
  planDay: { week: number; weekday: Weekday },
): string {
  const daysIntoWeek = daysIntoPlanWeek(
    planDay.weekday,
    weekdayIn(instant, timeZone),
  );

  return dayMonthIn(
    instant,
    timeZone,
    (planDay.week - 1) * DAYS_PER_WEEK + daysIntoWeek,
  );
}

async function viewFrom(
  signedIn: Page,
  view: { browser: Browser; appUrl: string; timeZone: string; path: string },
): Promise<Page> {
  const context = await view.browser.newContext({
    baseURL: view.appUrl,
    storageState: await signedIn.context().storageState(),
    timezoneId: view.timeZone,
  });
  const page = await context.newPage();

  await page.goto(view.path);

  return page;
}

test(
  "the coach is told what is missing, completes it, publishes version 1, finds the plan on week 1 and opens its document",
  { tag: "@critical" },
  async ({
    coachClient,
    coachProgramPage,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programDocument,
    programSetup,
    provisionCoach,
    provisionSubmittedClient,
    sessionCard,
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
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);

    // assert
    await programBuilder.expectDraftCount(DRAFT_PROBLEMS_LABEL);

    // act
    await programBuilder.openDraftReview(DRAFT_PROBLEMS_LABEL);

    // assert
    await programBuilder.expectDraftReviewRefusals([
      SESSIONS_WITHOUT_EXERCISES,
      EMPTY_CARDIO_DAY,
    ]);

    // act
    await programBuilder.closeDraftReview();
    await programBuilder.openPublishDialog();

    // assert
    await programBuilder.expectPublishRefusals([
      SESSIONS_WITHOUT_EXERCISES,
      EMPTY_CARDIO_DAY,
    ]);

    // act
    await programBuilder.followPublishRefusal(
      SESSIONS_WITHOUT_EXERCISES,
      FIRST_BLOCK,
    );
    await giveEverySessionOfFirstBlockAnExercise({
      libraryPanel,
      programBuilder,
      sessionCard,
    });
    await programBuilder.openPublishDialog();

    // assert
    await programBuilder.expectPublishRefusals([EMPTY_CARDIO_DAY]);

    // act
    await programBuilder.followPublishRefusal(EMPTY_CARDIO_DAY, FIRST_BLOCK);
    await turnCardioDaysIntoRestDays(programBuilder);
    await programBuilder.openBlockFromSections(1, "Foundation");

    // assert
    await programBuilder.expectDraftCount("1 thing worth a look");

    // act
    await programBuilder.openDraftReview("1 thing worth a look");

    // assert
    await programBuilder.expectDraftReviewWarnings([HARD_DAYS_WARNING]);

    // act
    await programBuilder.followDraftReviewWarning(
      HARD_DAYS_WARNING,
      SECOND_BLOCK,
    );
    await programBuilder.openPublishDialog();

    // assert
    await programBuilder.expectPublishWarnings([HARD_DAYS_WARNING]);
    await programBuilder.expectNothingRefusingPublish("Publish anyway");

    // act
    await programBuilder.publish("Publish anyway");

    // assert
    await coachProgramPage.expectPublishedToast(1);
    await coachProgramPage.expectOpenFor(client.clientId);
    await coachProgramPage.expectPublished({
      week: `Week 1 of ${WEEKS_IN_PLAN}`,
      published: /\d{1,2} \w+/,
      ends: /ends \d{1,2} \w+/,
    });
    await coachProgramPage.expectVersionListed(1);
    await expectOneH1AndNoSkippedLevels(page);

    // act
    await coachProgramPage.openDocument();

    // assert
    await programDocument.expectOpenAt(programDocumentPath(client.clientId, 1));
    await programDocument.expectCoverNames(1);

    // act
    await programDocument.goBackBy(`Back to ${client.firstName}'s program`);

    // assert
    await coachProgramPage.expectOpenFor(client.clientId);

    // act
    await coachClient.open(client.clientId);

    // assert
    await coachClient.expectPublishedProgram(`Week 1 of ${WEEKS_IN_PLAN}`);

    // act
    await coachClient.viewProgram();

    // assert
    await coachProgramPage.expectOpenFor(client.clientId);

    // act
    await programBuilder.open(client.clientId);

    // assert
    await coachProgramPage.expectOpenFor(client.clientId);
  },
);

test(
  "the coach publishes version 1 and the client's paid coaching starts",
  { tag: "@critical" },
  async ({
    clientSettings,
    coachClient,
    coachClients,
    coachProgramPage,
    databasePool,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionCoach,
    provisionSubscribedClient,
    publicNav,
    scenarioTag,
    sessionCard,
    signIn,
    signInAsCoach,
    subscriptionRecords,
    wallClock,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);
    // arrange
    await provisionCoach();
    const client = await provisionSubscribedClient({
      start: "immediate",
      daysSincePayment: 0,
    });
    await recordAnswersApproved(databasePool, client);
    await page.goto("/store");
    await signInAsCoach();
    await exerciseRequests.createManyAccepted([
      ...SESSION_LIBRARY,
      ...WARM_UP_LIBRARY,
    ]);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openPublishDialog();
    await programBuilder.followPublishRefusal(
      SESSIONS_WITHOUT_EXERCISES,
      FIRST_BLOCK,
    );
    await giveEverySessionOfFirstBlockAnExercise({
      libraryPanel,
      programBuilder,
      sessionCard,
    });
    await programBuilder.openPublishDialog();
    await programBuilder.followPublishRefusal(EMPTY_CARDIO_DAY, FIRST_BLOCK);
    await turnCardioDaysIntoRestDays(programBuilder);
    await programBuilder.openPublishDialog();
    await programBuilder.expectNothingRefusingPublish("Publish anyway");

    // act
    await programBuilder.publish("Publish anyway");

    // assert
    await coachProgramPage.expectPublishedToast(1);

    // act
    await coachClient.open(client.clientId);

    // assert
    const today = wallClock.read();
    await coachClient.expectSubscription({
      "Start program": dayMonthFormatter.format(today),
      "Renews on": dayMonthFormatter.format(paidThrough(today)),
    });
    await coachClient.expectStatus("Active");
    const storedPaidThrough = await subscriptionRecords.paidThroughOf(
      client.clientId,
    );
    const subscription = await readStripeSubscription(
      client.subscription.subscriptionId,
    );
    expect(subscription.pause_collection).toBeNull();
    expect(subscription.status).toBe("trialing");
    expect(subscription.trial_end).toBe(
      Math.floor(storedPaidThrough.getTime() / MILLISECONDS_PER_SECOND),
    );

    // act
    await coachClients.open();
    await coachClients.search(scenarioTag);
    await coachClients.filterByStatus("Active");

    // assert
    await coachClients.expectRows([client.fullName]);
    await coachClients.expectRow(client.fullName, "Active");

    // act
    await page.goto("/");
    await publicNav.signOut();
    await signIn();
    await clientSettings.open();

    // assert
    await clientSettings.expectPlan(
      PLAN_TITLE,
      `Active until ${dayMonthFormatter.format(storedPaidThrough)} · renews then unless you cancel first.`,
    );
  },
);

test(
  "the published program shows each viewer her own day's dates",
  { tag: "@critical" },
  async ({
    appUrl,
    browser,
    exerciseRequests,
    page,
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
    ]);
    const { publishingFrom, publishedBy } = await programSeed.publishedFor(
      client.clientId,
    );

    for (const timeZone of [FAR_EAST, FAR_WEST]) {
      // act
      const viewer = await viewFrom(page, {
        browser,
        appUrl,
        timeZone,
        path: `/coach/clients/${client.clientId}/program`,
      });

      // assert
      const published = [
        ...new Set([
          dayMonthIn(publishingFrom, timeZone),
          dayMonthIn(publishedBy, timeZone),
        ]),
      ].join("|");
      const ends = [
        ...new Set([
          dayMonthIn(publishingFrom, timeZone, LAST_DAY_OFFSET),
          dayMonthIn(publishedBy, timeZone, LAST_DAY_OFFSET),
        ]),
      ].join("|");

      await new CoachProgramPage(viewer).expectPublished({
        week: `Week 1 of ${WEEKS_IN_PLAN}`,
        published: new RegExp(published),
        ends: new RegExp(`ends (?:${ends})`),
      });
      await viewer.context().close();
    }
  },
);

test(
  "the coach reads the published program week by week, and the choice survives a reload, the library and a second browser",
  { tag: "@completeness" },
  async ({
    appUrl,
    browser,
    coachClient,
    coachProgramPage,
    exerciseRequests,
    page,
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
    ]);
    const { publishingFrom, publishedBy } = await programSeed.publishedFor(
      client.clientId,
    );
    await setTallDesktopViewport(page);
    await coachProgramPage.open(client.clientId);

    // assert
    await coachProgramPage.expectWeekShown(1, WEEKS_IN_PLAN);

    // act
    await page.reload();
    await coachProgramPage.chooseWeekFromTimeline(5, WEEKS_IN_PLAN);

    // assert
    await coachProgramPage.expectWeekFocused(5, WEEKS_IN_PLAN);

    // act
    await coachProgramPage.chooseWeekFromTimeline(
      WEEKS_IN_PLAN - 1,
      WEEKS_IN_PLAN,
    );
    await coachProgramPage.pressNextWeekWithKeyboard();

    // assert
    await coachProgramPage.expectWeekShown(WEEKS_IN_PLAN, WEEKS_IN_PLAN);
    await coachProgramPage.expectWeekFocused(WEEKS_IN_PLAN, WEEKS_IN_PLAN);

    // act
    await coachProgramPage.chooseWeekFromTimeline(2, WEEKS_IN_PLAN);
    const lastSession = lastSessionOfPlanWeek(
      weekdayIn(publishedBy, Intl.DateTimeFormat().resolvedOptions().timeZone),
    );
    const day = { weekday: lastSession.weekday, session: lastSession.name };
    await coachProgramPage.chooseDay(day);

    // assert
    await coachProgramPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await coachProgramPage.expectDayShown(day);
    await coachProgramPage.expectAddressHolds({ week: 2, day: day.weekday });
    await expectOneH1AndNoSkippedLevels(page);

    // act
    const lift = mainLiftOf(day.session);
    await coachProgramPage.openExerciseDetail(lift);

    // assert
    await coachProgramPage.expectExerciseDetailOpen(lift);

    // act
    await coachProgramPage.closeExerciseDetail();
    await page.reload();

    // assert
    await coachProgramPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await coachProgramPage.expectDayShown(day);

    // act
    await coachProgramPage.openExerciseDetail(lift);
    await coachProgramPage.editInExerciseLibrary();
    await page.goBack();

    // assert
    await coachProgramPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await coachProgramPage.expectDayShown(day);
    await coachProgramPage.expectAddressHolds({ week: 2, day: day.weekday });

    // act
    await coachProgramPage.openExerciseDetail(lift);
    const liftId = await coachProgramPage.libraryIdOfOpenExercise();
    await coachProgramPage.closeExerciseDetail();
    await exerciseRequests.archiveAccepted(liftId);
    await page.reload();

    // assert
    await coachProgramPage.expectDayShown(day);
    await coachProgramPage.expectExerciseArchived(lift);

    // act
    await coachProgramPage.openExerciseDetail(lift);

    // assert
    await coachProgramPage.expectNoLibraryLinkInDetail();

    // act
    await coachProgramPage.closeExerciseDetail();
    await exerciseRequests.restoreAccepted(liftId);
    await page.reload();

    // assert
    await coachProgramPage.expectDayShown(day);
    await coachProgramPage.expectExerciseNotArchived(lift);

    // act
    await coachProgramPage.openExerciseDetail(lift);

    // assert
    await coachProgramPage.expectLibraryLinkInDetail();

    // act
    await coachProgramPage.closeExerciseDetail();
    const viewer = await viewFrom(page, {
      browser,
      appUrl,
      timeZone: FAR_EAST,
      path: coachProgramPage.addressPath(),
    });
    const viewerPage = new CoachProgramPage(viewer);

    // assert
    await viewerPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await viewerPage.expectDayShown({
      ...day,
      date: new RegExp(
        [publishingFrom, publishedBy]
          .map((instant) =>
            dayMonthOfPlanDayIn(instant, FAR_EAST, {
              week: 2,
              weekday: day.weekday,
            }),
          )
          .map(escapedPattern)
          .join("|"),
      ),
    });
    await viewer.context().close();

    // act
    await coachClient.open(client.clientId);
    await coachProgramPage.openWeekFromProgramCard(3, WEEKS_IN_PLAN);

    // assert
    await coachProgramPage.expectWeekShown(3, WEEKS_IN_PLAN);
    await coachProgramPage.expectOpenFor(client.clientId);

    // act
    // Going offline next: nothing on screen says the week's data is loaded.
    await page.reload({ waitUntil: "networkidle" });
    await page.context().setOffline(true);
    await coachProgramPage.chooseNextWeek(4, WEEKS_IN_PLAN);
    await coachProgramPage.chooseDay(day);

    // assert
    await coachProgramPage.expectWeekShown(4, WEEKS_IN_PLAN);
    await coachProgramPage.expectDayShown(day);
    await coachProgramPage.expectAddressHolds({
      week: 4,
      day: day.weekday,
    });
    await coachProgramPage.expectNoErrorPage();
    await page.context().setOffline(false);
  },
);

test(
  "the coach discards another client's draft and the client's page offers to build again",
  { tag: "@critical" },
  async ({
    coachClient,
    page,
    programBuilder,
    programSetup,
    provisionClientInState,
    provisionCoach,
    signInAsCoach,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await provisionCoach();
    const client = await provisionClientInState("approved");
    await page.goto("/store");
    await signInAsCoach();
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);

    // act
    await programBuilder.openDiscardConfirmation();
    await programBuilder.keepDraft();

    // assert
    await programBuilder.expectOpenFor(client.fullName, client.clientId);

    // act
    await programBuilder.openDiscardConfirmation();
    await programBuilder.discardDraft();

    // assert
    await coachClient.expectProgramReadyToBuild(client.gender);
  },
);
