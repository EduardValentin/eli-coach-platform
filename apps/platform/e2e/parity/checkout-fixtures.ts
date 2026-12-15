import type { Browser } from "@playwright/test";
import type pg from "pg";

import { SAMPLE_PROMO_SIGNUPS } from "../../test-support/promo-signups";
import type { PromoSignupSeed } from "../support/promo-signup-records";
import { AssessmentCallFixture } from "./assessment-call-fixture";
import type { ParityRun } from "./parity-run";
import { PaymentLinkFixture } from "./payment-link-fixture";
import {
  type ConfirmationLinkKind,
  WAITLIST_FIXTURE_VARIABLE,
  waitlistFixtureOf,
  WaitlistFixture,
} from "./waitlist-fixture";

export type CheckoutFixtureRecord = {
  visitorEmails: string[];
  waitlistEmails: string[];
  openedAvailability: boolean;
};

export const NO_CHECKOUT_FIXTURES: CheckoutFixtureRecord = {
  visitorEmails: [],
  waitlistEmails: [],
  openedAvailability: false,
};

const PROMO_SIGNUP_SEEDS: readonly PromoSignupSeed[] = SAMPLE_PROMO_SIGNUPS.map(
  ({ email, signedUpAt, status }) => ({
    email,
    signedUpAt: new Date(signedUpAt),
    status,
  }),
);

const FIRST_CALL_HOURS_AGO = 2;
const HOURS_BETWEEN_CALLS = 2;

type CheckoutFixturesOptions = {
  run: ParityRun<CheckoutFixtureRecord>;
  pool: pg.Pool;
  browser: Browser;
  realUrl: string;
  log: (message: string) => void;
};

export type CheckoutParams = {
  paymentLinkToken: string;
  waitlistConfirmationToken?: string;
  waitlistReservedToken?: string;
  waitlistRegularToken?: string;
  waitlistInvalidToken?: string;
  reducedPaymentLinkToken?: string;
};

export class CheckoutFixtures {
  private readonly calls: AssessmentCallFixture;
  private readonly links: PaymentLinkFixture;
  private readonly waitlist: WaitlistFixture;

  constructor(private readonly options: CheckoutFixturesOptions) {
    this.calls = new AssessmentCallFixture(options.pool);
    this.links = new PaymentLinkFixture(options.pool);
    this.waitlist = new WaitlistFixture(options.pool);
  }

  async mint(): Promise<CheckoutParams> {
    const fixture = waitlistFixtureOf(process.env[WAITLIST_FIXTURE_VARIABLE]);
    const { run, log } = this.options;
    run.update({
      openedAvailability: await this.calls.openAvailabilityIfNone(),
    });
    const paymentLinkToken = await this.issueLinkForNewCall();
    log(`minted a payment link for a regular-price visitor`);

    if (
      fixture.kind === "promo-signups" ||
      fixture.kind === "promo-signups-empty"
    ) {
      await this.holdExactlyPromoSignups(
        fixture.kind === "promo-signups" ? PROMO_SIGNUP_SEEDS : [],
      );

      return { paymentLinkToken };
    }

    const confirmationTokens = await this.issueConfirmationLinks();

    if (fixture.kind === "reduced-entry") {
      const reducedPaymentLinkToken = await this.issueLinkForNewCall((email) =>
        this.holdReducedSpot(email),
      );
      log("minted a payment link for a visitor holding a reduced-price spot");

      return {
        paymentLinkToken,
        reducedPaymentLinkToken,
        waitlistReservedToken: await this.issueConfirmationLink("reserved"),
        ...confirmationTokens,
      };
    }

    await this.holdExactlyReducedEntries(
      fixture.kind === "reduced-entries" ? fixture.count : 0,
    );

    return { paymentLinkToken, ...confirmationTokens };
  }

  private async issueLinkForNewCall(
    arrange: (email: string) => Promise<void> = async () => undefined,
  ): Promise<string> {
    const { run, browser, realUrl } = this.options;
    const email = run.mintEmail();
    run.update({ visitorEmails: [...run.record.visitorEmails, email] });
    await arrange(email);
    const callId = await this.calls.bookAndEnd({
      browser,
      baseURL: realUrl,
      email,
      hoursAgo:
        FIRST_CALL_HOURS_AGO +
        HOURS_BETWEEN_CALLS * (run.record.visitorEmails.length - 1),
    });

    return this.links.issueFor(callId);
  }

  private async issueConfirmationLinks(): Promise<
    Pick<
      CheckoutParams,
      | "waitlistConfirmationToken"
      | "waitlistRegularToken"
      | "waitlistInvalidToken"
    >
  > {
    return {
      waitlistConfirmationToken: await this.issueConfirmationLink("ready"),
      waitlistRegularToken: await this.issueConfirmationLink("regular"),
      waitlistInvalidToken: await this.issueConfirmationLink("invalid"),
    };
  }

  private async issueConfirmationLink(
    kind: ConfirmationLinkKind,
  ): Promise<string> {
    const { run } = this.options;
    const email = `parity-${run.record.runId}-confirm-${kind}@evoa.fit`;
    run.update({ waitlistEmails: [...run.record.waitlistEmails, email] });

    return this.waitlist.issueConfirmationLink(email, kind);
  }

  private async holdReducedSpot(email: string): Promise<void> {
    const { run } = this.options;
    run.update({ waitlistEmails: [...run.record.waitlistEmails, email] });
    await this.waitlist.confirmReducedEntry(email);
  }

  private async holdExactlyPromoSignups(
    rows: readonly PromoSignupSeed[],
  ): Promise<void> {
    const { run, log } = this.options;
    run.update({
      waitlistEmails: [
        ...run.record.waitlistEmails,
        ...rows.map(({ email }) => email),
      ],
    });
    await this.waitlist.holdExactlyPromoSignups(rows);
    log(`the waitlist table holds exactly ${rows.length} promo sign-ups`);
  }

  private async holdExactlyReducedEntries(count: number): Promise<void> {
    const { run, log } = this.options;
    const emails = Array.from(
      { length: count },
      (_, index) => `parity-${run.record.runId}-reduced-${index + 1}@evoa.fit`,
    );
    run.update({ waitlistEmails: [...run.record.waitlistEmails, ...emails] });
    await this.waitlist.holdExactlyReducedEntries(emails);
    log(`the campaign holds exactly ${count} reduced-price entries`);
  }
}

export async function removeCheckoutFixtures(options: {
  record: CheckoutFixtureRecord;
  pool: pg.Pool;
  log: (message: string) => void;
}): Promise<void> {
  const { record, pool, log } = options;
  const calls = new AssessmentCallFixture(pool);

  log(
    `Payment links: removed ${await new PaymentLinkFixture(pool).removeOfCallsBooked(record.visitorEmails)}`,
  );
  log(
    `Assessment calls: removed ${await calls.removeBookedBy(record.visitorEmails)}`,
  );
  log(
    `Waitlist entries: removed ${await new WaitlistFixture(pool).removeEntries(record.waitlistEmails)}`,
  );

  if (record.openedAvailability) await calls.removeOpenedAvailability();
}
