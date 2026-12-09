import { EVOA_FITNESS_PRIVACY_EMAIL } from "~/shared/brand";
import { InMemoryProductEmailAdapter } from "~/shared/email/index.server";
import { describe, expect, it } from "vitest";

import { createWaitlistEmailsAdapter } from "./create-waitlist-emails-adapter.server";
import { EmailWaitlistEmailsAdapter } from "./email-waitlist-emails-adapter.server";

function createAdapter(
  inMemoryProductEmailAdapter: InMemoryProductEmailAdapter,
) {
  return createWaitlistEmailsAdapter(inMemoryProductEmailAdapter, {
    appBasePath: "/",
    clockPort: { now: () => new Date("2026-12-09T10:00:00.000Z") },
    contactEmail: "questions@evoa.fit",
    privacyEmail: EVOA_FITNESS_PRIVACY_EMAIL,
    publicAppUrl: "https://evoa.fit",
  });
}

describe("createWaitlistEmailsAdapter", () => {
  it("returns the email waitlist emails", () => {
    // arrange
    const inMemoryProductEmailAdapter = new InMemoryProductEmailAdapter();

    // act
    const waitlistEmailsPort = createAdapter(inMemoryProductEmailAdapter);

    // assert
    expect(waitlistEmailsPort).toBeInstanceOf(EmailWaitlistEmailsAdapter);
  });

  it("uses the stable privacy contact while retaining the contact address for questions", async () => {
    // arrange
    const inMemoryProductEmailAdapter = new InMemoryProductEmailAdapter();
    const waitlistEmailsPort = createAdapter(inMemoryProductEmailAdapter);

    // act
    await waitlistEmailsPort.sendOutcome({
      email: "eli@example.com",
      entryId: 7,
      offer: { plan: "all-bundles", campaignSlug: "all-bundles-launch-1" },
      pricing: "reduced",
    });

    // assert
    const [sentEmail] = inMemoryProductEmailAdapter.sent;

    expect(inMemoryProductEmailAdapter.sent).toHaveLength(1);
    expect(sentEmail?.text).toContain("questions@evoa.fit");
    expect(sentEmail?.text).toContain(`mailto:${EVOA_FITNESS_PRIVACY_EMAIL}?`);
  });
});
