import type { Browser } from "@playwright/test";
import type pg from "pg";

import { endCall, findCallIdByEmail } from "../support/assessment-calls";
import { BookingPage } from "../support/booking-page";
import { CoachAvailability } from "../support/coach-availability";

const BOOKED_HEADING = "You're booked!";
const BOOKING_TIMEOUT_MS = 60_000;
const NO_AVAILABILITY = `select 1 from app.coach_availability limit 1`;
const DELETE_AVAILABILITY = `delete from app.coach_availability`;
const RESERVATIONS_OF_CALLS = `
  select reservation_id as id from app.assessment_calls
  where visitor_email = any($1)
`;
const DELETE_CALLS = `delete from app.assessment_calls where visitor_email = any($1)`;
const DELETE_RESERVATIONS = `
  delete from app.coach_time_reservations where id = any($1::uuid[])
`;

export class AssessmentCallFixture {
  constructor(private readonly pool: pg.Pool) {}

  // The booking page offers nothing while the coach has no availability, so a
  // database without any gets one that teardown removes again.
  async openAvailabilityIfNone(): Promise<boolean> {
    const { rowCount } = await this.pool.query(NO_AVAILABILITY);

    if (rowCount) return false;

    await new CoachAvailability(this.pool).openEveryDay();

    return true;
  }

  async bookAndEnd(options: {
    browser: Browser;
    baseURL: string;
    email: string;
  }): Promise<string> {
    const context = await options.browser.newContext({
      baseURL: options.baseURL,
    });
    context.setDefaultTimeout(BOOKING_TIMEOUT_MS);

    try {
      const page = await context.newPage();
      await new BookingPage(page).bookSoonestCall({
        email: options.email,
        firstName: "Parity",
        lastName: "Visitor",
      });
      await page.getByRole("heading", { name: BOOKED_HEADING }).waitFor();
    } finally {
      await context.close();
    }

    const callId = await findCallIdByEmail(this.pool, options.email);
    await endCall(this.pool, callId);

    return callId;
  }

  async removeBookedBy(visitorEmails: readonly string[]): Promise<number> {
    const { rows } = await this.pool.query<{ id: string }>(
      RESERVATIONS_OF_CALLS,
      [visitorEmails],
    );
    const { rowCount } = await this.pool.query(DELETE_CALLS, [visitorEmails]);
    await this.pool.query(DELETE_RESERVATIONS, [rows.map(({ id }) => id)]);

    return rowCount ?? 0;
  }

  async removeOpenedAvailability(): Promise<void> {
    await this.pool.query(DELETE_AVAILABILITY);
  }
}
