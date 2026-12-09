import { describe, expect, it, vi } from "vitest";

import type { ProductEmailPort } from "~/shared/email/index.server";
import type {
  WaitlistEmailDelivery,
  WaitlistSignupPricing,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";

import { EmailWaitlistEmailsAdapter } from "./email-waitlist-emails-adapter.server";

const offer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;
const LINK_ID = "4b0b6f0e-2f7a-4a4b-9b39-4a3f0f1d5c11";
const RAW_TOKEN = "Zm9vYmFyYmF6cXV4cXV1eGNvcmdl";

type ProductEmailResult = Awaited<ReturnType<ProductEmailPort["send"]>>;

function createProductEmail(
  result: ProductEmailResult = { kind: "sent", providerMessageId: "email_1" },
) {
  return {
    provider: "resend",
    send: vi.fn().mockResolvedValue(result),
  } satisfies ProductEmailPort;
}

function createAdapter(
  productEmail: ProductEmailPort,
  appBasePath: string = "/",
) {
  return new EmailWaitlistEmailsAdapter(productEmail, {
    appBasePath,
    clockPort: { now: () => new Date("2026-12-09T10:00:00.000Z") },
    contactEmail: "contact@evoa.fit",
    privacyEmail: "privacy@evoa.fit",
    publicAppUrl: "https://evoa.fit",
  });
}

function sentEmailOf(productEmail: ReturnType<typeof createProductEmail>) {
  const sentEmail = productEmail.send.mock.calls[0]?.[0];

  if (!sentEmail) {
    throw new Error("Expected an email to be sent.");
  }

  return sentEmail;
}

async function sendConfirmation(
  adapter: EmailWaitlistEmailsAdapter,
): Promise<WaitlistEmailDelivery> {
  return adapter.sendConfirmation({
    email: "eli@example.com",
    linkId: LINK_ID,
    rawToken: RAW_TOKEN,
    reducedPricing: "offered",
  });
}

async function sendOutcome(
  adapter: EmailWaitlistEmailsAdapter,
  pricing: WaitlistSignupPricing,
): Promise<WaitlistEmailDelivery> {
  return adapter.sendOutcome({
    email: "eli@example.com",
    entryId: 7,
    offer,
    pricing,
  });
}

describe("EmailWaitlistEmailsAdapter confirmation email", () => {
  it.each([
    ["/", "https://evoa.fit/waitlist/confirm#"],
    ["/app", "https://evoa.fit/app/waitlist/confirm#"],
  ])(
    "links to the confirmation page under base path %s with the token in the fragment",
    async (appBasePath, pageUrl) => {
      // arrange
      const productEmail = createProductEmail();

      // act
      await sendConfirmation(createAdapter(productEmail, appBasePath));

      // assert
      const sentEmail = sentEmailOf(productEmail);

      expect(sentEmail.text).toContain(`${pageUrl}${RAW_TOKEN}`);
      expect(sentEmail.html).toContain(`${pageUrl}${RAW_TOKEN}`);
    },
  );

  it("sends to the signup's email once per link", async () => {
    // arrange
    const productEmail = createProductEmail();

    // act
    await sendConfirmation(createAdapter(productEmail));

    // assert
    expect(productEmail.send).toHaveBeenCalledWith(
      expect.objectContaining({
        idempotencyKey: `waitlist-confirmation:${LINK_ID}`,
        subject: "Confirm your email to join the Eli waitlist",
        to: "eli@example.com",
      }),
    );
  });

  it("offers the privacy withdrawal and the contact address", async () => {
    // arrange
    const productEmail = createProductEmail();

    // act
    await sendConfirmation(createAdapter(productEmail));

    // assert
    const sentEmail = sentEmailOf(productEmail);

    expectFunctionalMailtoLinks(sentEmail.html);
    expectFunctionalMailtoLinks(sentEmail.text);
  });

  it.each<[ProductEmailResult, WaitlistEmailDelivery]>([
    [{ kind: "sent", providerMessageId: "email_1" }, "sent"],
    [{ kind: "unconfirmed" }, "unacknowledged"],
    [{ kind: "rejected", reason: "validation_error" }, "rejected"],
  ])("answers the provider's %o as %s", async (result, delivery) => {
    // arrange
    const adapter = createAdapter(createProductEmail(result));

    // act
    const answer = await sendConfirmation(adapter);

    // assert
    expect(answer).toBe(delivery);
  });
});

describe("EmailWaitlistEmailsAdapter outcome email", () => {
  it.each<WaitlistSignupPricing>(["reduced", "regular"])(
    "sends the %s pricing outcome once per entry with working mail links",
    async (pricing) => {
      // arrange
      const productEmail = createProductEmail();

      // act
      await sendOutcome(createAdapter(productEmail), pricing);

      // assert
      const sentEmail = sentEmailOf(productEmail);

      expect(sentEmail).toMatchObject({
        idempotencyKey: "waitlist-outcome:7",
        to: "eli@example.com",
      });
      expect(sentEmail.subject.trim().length).toBeGreaterThan(0);
      expectFunctionalMailtoLinks(sentEmail.html);
      expectFunctionalMailtoLinks(sentEmail.text);
    },
  );

  it.each<WaitlistSignupPricing>(["reduced", "regular"])(
    "labels the %s pricing outcome with the plain waitlist eyebrow",
    async (pricing) => {
      // arrange
      const productEmail = createProductEmail();

      // act
      await sendOutcome(createAdapter(productEmail), pricing);

      // assert
      const sentEmail = sentEmailOf(productEmail);

      expect(sentEmail.html).toContain(">WAITLIST<");
      expect(sentEmail.html).not.toContain("CONFIRMED");
    },
  );

  it("keeps the reduced-pricing round small without naming who it is for", async () => {
    // arrange
    const productEmail = createProductEmail();

    // act
    await sendOutcome(createAdapter(productEmail), "reduced");

    // assert
    const sentEmail = sentEmailOf(productEmail);

    expect(sentEmail.text).toContain(
      "Thanks for jumping on the waitlist. I keep this round small on purpose — only a handful of people, so I can actually be there for each of you.",
    );
    expect(sentEmail.html).not.toContain("handful of women");
  });

  it("places the regular pricing allocation before the confirmation", async () => {
    // arrange
    const productEmail = createProductEmail();

    // act
    await sendOutcome(createAdapter(productEmail), "regular");

    // assert
    const sentEmail = sentEmailOf(productEmail);

    expect(sentEmail.text).toContain("Reduced-price spots were already full.");
    expect(sentEmail.text).toContain(
      "You joined successfully. Reduced-price spots were taken before you confirmed.",
    );
    expect(sentEmail.html).toContain(
      "You joined the waitlist successfully. Reduced-price spots were taken before you confirmed.",
    );
    expect(`${sentEmail.text}${sentEmail.html}`).not.toContain(
      "full when you joined",
    );
  });

  it("selects distinct output for each pricing outcome", async () => {
    // arrange
    const reducedEmail = createProductEmail();
    const regularEmail = createProductEmail();

    // act
    await sendOutcome(createAdapter(reducedEmail), "reduced");
    await sendOutcome(createAdapter(regularEmail), "regular");

    // assert
    expect(sentEmailOf(reducedEmail).html).not.toBe(
      sentEmailOf(regularEmail).html,
    );
    expect(sentEmailOf(reducedEmail).text).not.toBe(
      sentEmailOf(regularEmail).text,
    );
  });
});

function extractMailtoUrls(content: string): URL[] {
  return [...content.matchAll(/mailto:[^\s"'<>]+/g)].map(
    (match) => new URL(match[0]),
  );
}

function expectFunctionalMailtoLinks(content: string): void {
  const mailtoUrls = extractMailtoUrls(content);
  const contactUrl = mailtoUrls.find(
    (url) => decodeURIComponent(url.pathname) === "contact@evoa.fit",
  );
  const privacyUrl = mailtoUrls.find(
    (url) => decodeURIComponent(url.pathname) === "privacy@evoa.fit",
  );

  expect(contactUrl).toBeDefined();
  expect(privacyUrl?.searchParams.get("subject")?.trim()).toMatch(/\S/);
}
