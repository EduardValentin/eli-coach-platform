import { dayNameOf } from "../support/check-in-moments";
import {
  closedCheckInDays,
  COACH_TIME_ZONE,
  coachDayAfter,
} from "../support/coach-availability";
import { expect, test } from "../support/fixtures";

const JOURNEY_TIMEOUT_MS = 240_000;

test.use({ timezoneId: COACH_TIME_ZONE });

test(
  "after the coach's hours end for the day, the booking page and the check-in pickers offer nothing today and open again on the first day the notice allows",
  { tag: "@completeness" },
  async ({
    bookingPage,
    checkInRequestDialog,
    checkInRequests,
    checkInScheduleDialog,
    clientCheckIns,
    coachAvailability,
    coachClient,
    page,
    provisionCoach,
    provisionSubmittedClient,
    publicNav,
    signIn,
    signInAsCoach,
    wallClock,
  }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    const today = wallClock.testStartedAt;
    const nextDay = coachDayAfter(today, 1);
    const dayAfterNext = coachDayAfter(today, 2);
    const daysWithoutCheckIn = closedCheckInDays(today);
    await coachAvailability.closeTodayBefore(today);
    await provisionCoach();
    const client = await provisionSubmittedClient("waiting");

    // act
    await bookingPage.expectDayUnavailable(today, COACH_TIME_ZONE);

    // assert
    await bookingPage.expectDayOffered(nextDay, COACH_TIME_ZONE);

    // arrange
    await page.goto("/store");
    await signIn();
    await clientCheckIns.open();

    // act
    const offered = await checkInRequests.openTimes();
    const offeredDays = offered.map((time) => dayNameOf(time, COACH_TIME_ZONE));

    // assert
    for (const day of daysWithoutCheckIn) {
      expect(offeredDays).not.toContain(dayNameOf(day, COACH_TIME_ZONE));
    }
    expect(offeredDays).toContain(dayNameOf(dayAfterNext, COACH_TIME_ZONE));

    // act
    await clientCheckIns.openRequestDialog();

    // assert
    for (const day of daysWithoutCheckIn) {
      await checkInRequestDialog.expectDayUnavailable(day, COACH_TIME_ZONE);
    }
    await checkInRequestDialog.expectDayOffered(dayAfterNext, COACH_TIME_ZONE);

    // arrange
    await checkInRequestDialog.closeWithEscape();
    await page.goto("/");
    await publicNav.signOut();
    await page.goto("/store");
    await signInAsCoach();
    await coachClient.open(client.clientId);

    // act
    await coachClient.openScheduleDialog();

    // assert
    for (const day of daysWithoutCheckIn) {
      await checkInScheduleDialog.expectDayUnavailable(day, COACH_TIME_ZONE);
    }
    await checkInScheduleDialog.expectDayOffered(dayAfterNext, COACH_TIME_ZONE);
  },
);
