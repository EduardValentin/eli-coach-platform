import { expect, type Browser, type Page } from "@playwright/test";

import { CoachProgramPage } from "../support/coach-program-page";
import { test } from "../support/fixtures";
import { escapedPattern } from "../support/locator-text";
import { expectOneH1AndNoSkippedLevels } from "../support/heading-outline";
import type { LibraryPanel } from "../support/library-panel";
import type { ProgramBuilderPage } from "../support/program-builder-page";
import type { SessionCard } from "../support/session-card";
import { SESSION_LIBRARY, WARM_UP_LIBRARY } from "../support/session-library";
import { setTallDesktopViewport } from "../support/viewport";

const JOURNEY_TIMEOUT_MS = 300_000;

const FAR_EAST = "Pacific/Kiritimati";
const FAR_WEST = "Pacific/Pago_Pago";

const SESSIONS_WITHOUT_EXERCISES =
  "Foundation block 1 has sessions without exercises before the next check-in form";
const EMPTY_CARDIO_DAY =
  "Foundation block 1 has an empty cardio day before the next check-in form";
const FIRST_BLOCK = "Block 1 · Foundation";
const SECOND_BLOCK = "Block 2 · Hypertrophy";
const UNDER_TWICE_WARNING = "Quadriceps is trained on fewer than 2 days";

const FIRST_BLOCK_SESSIONS = [
  { name: "Full Body A", mainLift: "Back squat" },
  { name: "Full Body B", mainLift: "Front squat" },
  { name: "Full Body C", mainLift: "Goblet squat" },
] as const;

function mainLiftOf(session: string): string {
  const lift = FIRST_BLOCK_SESSIONS.find(({ name }) => name === session);
  if (!lift) throw new Error(`No main lift is arranged for ${session}`);

  return lift.mainLift;
}

const WEEKS_IN_PLAN = 11;
const DAYS_PER_WEEK = 7;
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

/** Block 2 trains the quadriceps in one session only, which is worth a look and refuses nothing. */
async function trainQuadricepsOnOneDayOfSecondBlock({
  libraryPanel,
  programBuilder,
  sessionCard,
}: BuilderSteps): Promise<void> {
  const { name, mainLift } = FIRST_BLOCK_SESSIONS[0];

  await programBuilder.openBlockFromSections(2, "Hypertrophy");
  await programBuilder.openStrengthDay(name);
  await sessionCard.openLibraryFor("A · Main lift");
  await libraryPanel.add(mainLift);
  await sessionCard.expectCardLabels([`A ${mainLift}`]);
  await programBuilder.closeExerciseLibrary();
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

const WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function weekdayIn(instant: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone })
    .format(new Date(instant))
    .toLowerCase();
}

function dayMonthOfPlanDayIn(
  instant: number,
  timeZone: string,
  planDay: { week: number; weekday: string },
): string {
  const daysIntoWeek =
    (WEEKDAY_KEYS.indexOf(planDay.weekday) -
      WEEKDAY_KEYS.indexOf(weekdayIn(instant, timeZone)) +
      DAYS_PER_WEEK) %
    DAYS_PER_WEEK;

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
  "the coach is told what is missing, completes it, publishes version 1 and finds the plan on week 1",
  { tag: "@critical" },
  async ({
    coachClient,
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
    ]);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);

    // assert
    await programBuilder.expectDraftCount(
      "2 problems to fix before publishing",
    );

    // act
    await programBuilder.openDraftReview("2 problems to fix before publishing");

    // assert
    await programBuilder.expectDraftReviewRefusals([
      SESSIONS_WITHOUT_EXERCISES,
      EMPTY_CARDIO_DAY,
    ]);

    // act
    await page.keyboard.press("Escape");
    // act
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
    await trainQuadricepsOnOneDayOfSecondBlock({
      libraryPanel,
      programBuilder,
      sessionCard,
    });
    await programBuilder.openBlockFromSections(1, "Foundation");

    // assert
    await programBuilder.expectDraftCount("1 thing worth a look");

    // act
    await programBuilder.openDraftReview("1 thing worth a look");

    // assert
    await programBuilder.expectDraftReviewWarnings([UNDER_TWICE_WARNING]);

    // act
    await programBuilder.followDraftReviewWarning(
      UNDER_TWICE_WARNING,
      SECOND_BLOCK,
    );
    await programBuilder.openPublishDialog();

    // assert
    await programBuilder.expectPublishWarnings([UNDER_TWICE_WARNING]);
    await programBuilder.expectNothingRefusingPublish("Publish anyway");

    // act
    await programBuilder.publish("Publish anyway");

    // assert
    await programPage.expectPublishedToast(1);
    await programPage.expectOpenFor(client.clientId);
    await programPage.expectPublished({
      week: `Week 1 of ${WEEKS_IN_PLAN}`,
      published: /\d{1,2} \w+/,
      ends: /ends \d{1,2} \w+/,
    });
    await programPage.expectVersionListed(1);
    await expectOneH1AndNoSkippedLevels(page);

    // act
    await coachClient.open(client.clientId);

    // assert
    await coachClient.expectPublishedProgram(`Week 1 of ${WEEKS_IN_PLAN}`);

    // act
    await coachClient.viewProgram();

    // assert
    await programPage.expectOpenFor(client.clientId);

    // act
    await programBuilder.open(client.clientId);

    // assert
    await programPage.expectOpenFor(client.clientId);
  },
);

test(
  "the published program shows each viewer her own day's dates",
  { tag: "@critical" },
  async ({
    appUrl,
    browser,
    coachClient,
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionCoach,
    provisionSubmittedClient,
    sessionCard,
    signInAsCoach,
    wallClock,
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
    ]);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(1, "Foundation");
    await giveEverySessionOfFirstBlockAnExercise({
      libraryPanel,
      programBuilder,
      sessionCard,
    });
    await turnCardioDaysIntoRestDays(programBuilder);
    await programBuilder.openPublishDialog();
    const publishingFrom = wallClock.read().getTime();
    await programBuilder.publish();
    await programPage.expectOpenFor(client.clientId);
    const publishedBy = wallClock.read().getTime();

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
    exerciseRequests,
    libraryPanel,
    page,
    programBuilder,
    programSetup,
    provisionCoach,
    provisionSubmittedClient,
    sessionCard,
    signInAsCoach,
    wallClock,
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
    ]);
    await coachClient.open(client.clientId);
    await coachClient.buildProgram();
    await programSetup.create();
    await programBuilder.expectOpenFor(client.fullName, client.clientId);
    await setTallDesktopViewport(page);
    await programBuilder.openBlockFromSections(1, "Foundation");
    await giveEverySessionOfFirstBlockAnExercise({
      libraryPanel,
      programBuilder,
      sessionCard,
    });
    await turnCardioDaysIntoRestDays(programBuilder);
    await programBuilder.openPublishDialog();
    const publishingFrom = wallClock.read().getTime();
    await programBuilder.publish();
    await programPage.expectOpenFor(client.clientId);
    const publishedBy = wallClock.read().getTime();

    // assert
    await programPage.expectWeekShown(1, WEEKS_IN_PLAN);

    // act
    await page.reload();
    await programPage.chooseWeekFromTimeline(5, WEEKS_IN_PLAN);

    // assert
    await programPage.expectWeekFocused(5, WEEKS_IN_PLAN);

    // act
    await programPage.chooseWeekFromTimeline(WEEKS_IN_PLAN - 1, WEEKS_IN_PLAN);
    await programPage.pressNextWeekWithKeyboard();

    // assert
    await programPage.expectWeekShown(WEEKS_IN_PLAN, WEEKS_IN_PLAN);
    await programPage.expectWeekFocused(WEEKS_IN_PLAN, WEEKS_IN_PLAN);

    // act
    await programPage.chooseWeekFromTimeline(2, WEEKS_IN_PLAN);
    const day = await programPage.chooseLastTrainingDay();

    // assert
    await programPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await programPage.expectDayShown(day);
    await programPage.expectAddressHolds({ week: 2, day: day.weekday });
    await expectOneH1AndNoSkippedLevels(page);

    // act
    const lift = mainLiftOf(day.session);
    await programPage.openExerciseDetail(lift);

    // assert
    await programPage.expectExerciseDetailOpen(lift);

    // act
    await programPage.closeExerciseDetail();
    await page.reload();

    // assert
    await programPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await programPage.expectDayShown(day);

    // act
    await programPage.openExerciseDetail(lift);
    await programPage.editInExerciseLibrary();
    await page.goBack();

    // assert
    await programPage.expectWeekShown(2, WEEKS_IN_PLAN);
    await programPage.expectDayShown(day);
    await programPage.expectAddressHolds({ week: 2, day: day.weekday });

    // act
    await programPage.openExerciseDetail(lift);
    const liftId = await programPage.libraryIdOfOpenExercise();
    await programPage.closeExerciseDetail();
    expect(await exerciseRequests.archive(liftId)).toMatchObject({
      status: 200,
    });
    await page.reload();

    // assert
    await programPage.expectDayShown(day);
    await programPage.expectExerciseArchived(lift);

    // act
    await programPage.openExerciseDetail(lift);

    // assert
    await programPage.expectNoLibraryLinkInDetail();

    // act
    await programPage.closeExerciseDetail();
    expect(await exerciseRequests.restore(liftId)).toMatchObject({
      status: 200,
    });
    await page.reload();

    // assert
    await programPage.expectDayShown(day);
    await programPage.expectExerciseNotArchived(lift);

    // act
    await programPage.openExerciseDetail(lift);

    // assert
    await programPage.expectLibraryLinkInDetail();

    // act
    await programPage.closeExerciseDetail();

    // act
    const viewer = await viewFrom(page, {
      browser,
      appUrl,
      timeZone: FAR_EAST,
      path: programPage.addressPath(),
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
    await programPage.openWeekFromProgramCard(3, WEEKS_IN_PLAN);

    // assert
    await programPage.expectWeekShown(3, WEEKS_IN_PLAN);
    await programPage.expectOpenFor(client.clientId);

    // act
    await page.reload({ waitUntil: "networkidle" });
    await page.context().setOffline(true);
    await programPage.chooseNextWeek(4, WEEKS_IN_PLAN);
    const offlineDay = await programPage.chooseLastTrainingDay();

    // assert
    await programPage.expectWeekShown(4, WEEKS_IN_PLAN);
    await programPage.expectDayShown(offlineDay);
    await programPage.expectAddressHolds({
      week: 4,
      day: offlineDay.weekday,
    });
    await programPage.expectNoErrorPage();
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
