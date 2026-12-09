import { emailTo, linkIn } from "../support/email-capture";
import { expect, test } from "../support/fixtures";
import { WAITLIST_CONFIRMATION_LINK } from "../support/waitlist-confirmation-page";

const CONFIRMATION_SUBJECT = "Confirm your email to join the Eli waitlist";
const JOURNEY_TIMEOUT_MS = 120_000;

test(
  "a visitor joins the waitlist, confirms her email from the link and takes a reduced-price spot",
  { tag: "@critical" },
  async ({ openWaitlistConfirmation, visitorEmail, waitlistLanding }) => {
    test.setTimeout(JOURNEY_TIMEOUT_MS);

    // arrange
    await waitlistLanding.open();
    const spotsBefore = await waitlistLanding.spotsLeft();

    // act
    await waitlistLanding.join(visitorEmail);

    // assert
    await waitlistLanding.expectOneMoreStep();
    const confirmationLink = linkIn(
      await emailTo(visitorEmail, CONFIRMATION_SUBJECT),
      WAITLIST_CONFIRMATION_LINK,
    );

    // act
    const confirmation = await openWaitlistConfirmation(confirmationLink);

    // assert
    await confirmation.expectAsksToConfirm();
    await waitlistLanding.reload();
    expect(await waitlistLanding.spotsLeft()).toBe(spotsBefore);

    // act
    await confirmation.confirm();

    // assert
    await confirmation.expectConfirmed();
    await waitlistLanding.reload();
    expect(await waitlistLanding.spotsLeft()).toBe(spotsBefore - 1);

    // act
    await confirmation.open(confirmationLink);

    // assert
    await confirmation.expectConfirmedEarlier();
  },
);
