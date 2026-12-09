import type { Browser } from "@playwright/test";
import type pg from "pg";

import { AssessmentCallFixture } from "./assessment-call-fixture";
import type { ParityRun } from "./parity-run";
import { PaymentLinkFixture } from "./payment-link-fixture";
import {
  type ConfirmationLinkKind,
  WAITLIST_FIXTURE_VARIABLE,
  waitlistFixtureOf,
  WaitlistFixture,
} from "./waitlist-fixture";
import { WAITLIST_REDUCED_PRICING_CAP } from "~/bounded-contexts/sales/waitlist/domain/waitlist";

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
  waitlistConfirmationToken: string;
  waitlistReservedToken: string;
  waitlistRegularToken: string;
  waitlistInvalidToken: string;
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
    const confirmationTokens = await this.issueConfirmationLinks();

    if (fixture === "reduced-entry") {
      const reducedPaymentLinkToken = await this.issueLinkForNewCall((email) =>
        this.holdReducedSpot(email),
      );
      log("minted a payment link for a visitor holding a reduced-price spot");

      return {
        paymentLinkToken,
        reducedPaymentLinkToken,
        ...confirmationTokens,
      };
    }

    if (fixture === "closed") await this.closeReducedPricing();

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
      | "waitlistReservedToken"
      | "waitlistRegularToken"
      | "waitlistInvalidToken"
    >
  > {
    return {
      waitlistConfirmationToken: await this.issueConfirmationLink("ready"),
      waitlistReservedToken: await this.issueConfirmationLink("reserved"),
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

  private async closeReducedPricing(): Promise<void> {
    const { run, log } = this.options;
    const emails = Array.from(
      { length: WAITLIST_REDUCED_PRICING_CAP },
      (_, index) => `parity-${run.record.runId}-closed-${index + 1}@evoa.fit`,
    );
    run.update({ waitlistEmails: [...run.record.waitlistEmails, ...emails] });
    const created = await this.waitlist.closeReducedPricing(emails);
    log(`closed the reduced-price spots with ${created.length} signups`);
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
