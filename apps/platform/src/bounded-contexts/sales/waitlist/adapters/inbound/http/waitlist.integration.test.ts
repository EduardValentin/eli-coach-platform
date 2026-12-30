import {
  PRIVACY_POLICY_VERSION,
  WAITLIST_MARKETING_CONSENT_VERSION,
} from "~/bounded-contexts/legal/public";
import { WAITLIST_TURNSTILE_ACTION } from "~/shared/submission-checks/bot-detection";
import {
  WAITLIST_REDUCED_PRICING_CAP,
  type WaitlistOffer,
  type WaitlistSignupPricing,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";
import { waitlistJoinResponseSchema } from "~/bounded-contexts/sales/waitlist/public/waitlist";
import {
  ApiIntegrationTestSuite,
  type SentEmail,
} from "~integration-test-config/api-integration-test-suite";
import {
  resendFailsWithoutVerdict,
  resendRejects,
} from "~integration-test-config/wire-mock/expectations/resend-emails";
import { turnstileTokenForAction } from "~integration-test-config/wire-mock/expectations/turnstile-siteverify";

const suite = new ApiIntegrationTestSuite({
  environment: { PAYMENTS_PROVIDER: "disabled" },
});
const waitlistSubmissionToken = turnstileTokenForAction(
  WAITLIST_TURNSTILE_ACTION,
);
const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} satisfies WaitlistOffer;
const agedConsentTimestamp = "2025-01-01T00:00:00.000Z";
const WAITLIST_PRICING_LABEL = "Waitlist pricing";
const FIRST_TO_KNOW_SENTENCE = "first to know when spots open";
const NORMAL_MODE_CTA = "Book a free call";
const PUBLIC_HOST = "platform.example";
const CONFIRMATION_EMAIL_SUBJECT =
  "Confirm your email to join the Eli waitlist";
const CONFIRMATION_LINK_PATTERN =
  /https?:\/\/[^\s"<]+\/waitlist\/confirm#([\w-]+)/;
const CONFIRMATION_LINK_PATTERN_GLOBAL = new RegExp(
  CONFIRMATION_LINK_PATTERN.source,
  "g",
);
const SIGNUP_INSTANT = new Date("2026-12-01T10:00:00.000Z");
const AFTER_THE_COOLDOWN = new Date("2026-12-01T10:05:00.000Z");
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

type WaitlistEntryRow = {
  id: number;
  email: string;
  campaignSlug: string;
  offerPlan: string;
  pricing: WaitlistSignupPricing;
  reducedSlot: number | null;
  privacyPolicyVersion: string;
  marketingConsentVersion: string;
  marketingConsentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt: Date | null;
};

type AdSourceRow = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
};

describe("waitlist API integration", () => {
  beforeAll(async () => {
    await suite.start();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it.each([
    "/api/subscriptions/bundle-page",
    "/api/subscriptions/subscription-cancellation",
    "/api/subscriptions/program-start",
    "/api/subscriptions/checkouts",
    "/api/subscriptions/payment-links",
    "/api/subscriptions/payment-method-session",
    "/api/stripe/webhooks",
  ])(
    "refuses direct payment requests to %s while accepting waitlist signups",
    async (path) => {
      const response = await suite.request(
        new Request(suite.url(path), { method: "POST" }),
      );
      expect(response.status).toBe(503);
    },
  );

  it.each(["/select-bundle", "/checkout/complete", "/store/checkout/complete"])(
    "shows the not-found page for %s",
    async (path) => {
      // arrange
      // act
      const response = await suite.request(new Request(suite.url(path)));
      // assert
      expect(response.status).toBe(404);
      expect(await response.text()).toContain("</html>");
    },
  );

  it("renders the spots left on the home page", async () => {
    // arrange
    // act
    const response = await requestHomePage();

    // assert
    const document = visibleText(await response.text());

    expect(response.status).toBe(200);
    expect(document).toContain("10 spots left");
  });

  it("answers the waitlist read with the places the home page shows, uncached", async () => {
    // arrange
    await joinAndConfirm("reader@example.com");

    // act
    const response = await suite.request(
      new Request(suite.url("/api/waitlist")),
    );

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 9, total: 10 },
    });
  });

  it("renders normal mode for a browser override", async () => {
    // arrange
    // act
    const response = await suite.request(
      new Request(suite.url("/?ff.WAITLIST_MODE=false")),
    );

    // assert
    const document = await response.text();

    expect(response.status).toBe(200);
    expect(document).toContain(NORMAL_MODE_CTA);
    expect(document).not.toContain("spots left");
  });

  it("observes persisted mode changes without restarting the server", async () => {
    // arrange
    await switchWaitlistModeOff();

    // act
    const normalModeResponse = await requestHomePage();

    // arrange
    await switchWaitlistModeOn();

    // act
    const waitlistModeResponse = await requestHomePage();

    // assert
    const normalModeDocument = await normalModeResponse.text();
    const waitlistModeDocument = await waitlistModeResponse.text();

    expect(normalModeResponse.status).toBe(200);
    expect(normalModeDocument).toContain(NORMAL_MODE_CTA);
    expect(normalModeDocument).not.toContain("spots left");
    expect(waitlistModeResponse.status).toBe(200);
    expect(visibleText(waitlistModeDocument)).toContain("10 spots left");
  });

  it("accepts a browser signup that reaches the server through the TLS-terminating proxy", async () => {
    // arrange
    const email = "eli@example.com";

    // act
    const response = await requestJoinThroughTlsProxy(email);

    // assert
    expect(response.status).toBe(201);
    await expect(readWaitlistEntries(email)).resolves.toHaveLength(1);
  });

  it("treats a missing persisted mode as disabled", async () => {
    // arrange
    await suite.postgres.executeSql({
      sql: "delete from app.feature_flags where name = $1",
      values: ["WAITLIST_MODE"],
    });

    // act
    const response = await requestHomePage();

    // assert
    const document = await response.text();

    expect(response.status).toBe(200);
    expect(document).toContain(NORMAL_MODE_CTA);
    expect(document).not.toContain("spots left");
  });

  it("persists a normalized unconfirmed signup with its consent evidence after a generic success response", async () => {
    // arrange
    // act
    const response = await requestJoin("  ELI@Example.COM  ");

    // assert
    const body = waitlistJoinResponseSchema.parse(await response.json());
    const rows = await readWaitlistEntries("eli@example.com");
    const [row] = rows;

    expect(response.status).toBe(201);
    expect(body).toEqual({ success: true });
    expect(rows).toHaveLength(1);
    expect(row).toMatchObject({
      email: "eli@example.com",
      campaignSlug: activeOffer.campaignSlug,
      offerPlan: activeOffer.plan,
      pricing: "regular",
      reducedSlot: null,
      confirmedAt: null,
      privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      marketingConsentVersion: WAITLIST_MARKETING_CONSENT_VERSION,
    });
    expect(row?.marketingConsentedAt).toBeInstanceOf(Date);
    expect(row?.createdAt).toBeInstanceOf(Date);
    expect(row?.updatedAt).toBeInstanceOf(Date);
  });

  it("records the campaign tags submitted with a signup", async () => {
    // arrange
    const adSource = {
      utm_source: "instagram",
      utm_medium: "paid",
      utm_campaign: "launch week",
      utm_content: "reel-1",
      utm_term: "women 30+",
    };

    // act
    const response = await requestJoinFromAd("eli@example.com", adSource);

    // assert
    expect(response.status).toBe(201);
    expect(await readAdSources("eli@example.com")).toEqual([adSource]);
  });

  it("accepts a signup whose campaign tags are missing, oversized or unreadable", async () => {
    // arrange
    const tags = {
      utm_source: "a".repeat(5_000),
      utm_medium: "\u0000",
      utm_campaign: "launch\u0000",
    };

    // act
    const response = await requestJoinFromAd("eli@example.com", tags);

    // assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ success: true });
    expect(await readAdSources("eli@example.com")).toEqual([
      {
        utm_source: "a".repeat(255),
        utm_medium: null,
        utm_campaign: "launch",
        utm_content: null,
        utm_term: null,
      },
    ]);
  });

  it("keeps the first submission's campaign tags and answers a repeat identically", async () => {
    // arrange
    const first = await requestJoinFromAd("eli@example.com", {
      utm_source: "instagram",
    });
    const recorded = await readAdSources("eli@example.com");

    // act
    const repeat = await requestJoinFromAd("eli@example.com", {
      utm_source: "facebook",
      utm_campaign: "retargeting",
    });

    // assert
    expect(repeat.status).toBe(first.status);
    expect(await repeat.json()).toEqual(await first.json());
    expect(recorded).toMatchObject([{ utm_source: "instagram" }]);
    expect(await readAdSources("eli@example.com")).toEqual(recorded);
  });

  it("registers a subaddressed email on a test runtime exactly as a main address", async () => {
    // arrange
    // act
    const response = await requestJoin("Eli+Launch@Example.com");

    // assert
    const rows = await readWaitlistEntries("eli+launch@example.com");

    expect(response.status).toBe(201);
    expect(rows).toHaveLength(1);
    await expect
      .poll(async () => suite.sentEmails())
      .toEqual([expect.objectContaining({ to: "eli+launch@example.com" })]);
  });

  it("refreshes signup consent evidence without changing registration identity", async () => {
    // arrange
    await requestJoin("eli@example.com");
    const [originalRow] = await readWaitlistEntries("eli@example.com");

    if (!originalRow) {
      throw new Error("Expected the original waitlist entry to exist.");
    }

    await ageConsentEvidence(originalRow.id);

    // act
    const duplicateResponse = await requestJoin(" ELI@example.com ");

    // assert
    const body = waitlistJoinResponseSchema.parse(
      await duplicateResponse.json(),
    );
    const refreshedRows = await readWaitlistEntries("eli@example.com");
    const refreshedRow = refreshedRows[0]!;

    expect(duplicateResponse.status).toBe(201);
    expect(body).toEqual({ success: true });
    expect(refreshedRows).toHaveLength(1);
    expect(refreshedRow).toMatchObject({
      id: originalRow.id,
      email: originalRow.email,
      campaignSlug: originalRow.campaignSlug,
      offerPlan: originalRow.offerPlan,
      pricing: originalRow.pricing,
      privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      marketingConsentVersion: WAITLIST_MARKETING_CONSENT_VERSION,
      createdAt: originalRow.createdAt,
    });
    expect(refreshedRow.marketingConsentedAt.getTime()).toBeGreaterThan(
      new Date(agedConsentTimestamp).getTime(),
    );
    expect(refreshedRow.updatedAt.getTime()).toBeGreaterThan(
      new Date(agedConsentTimestamp).getTime(),
    );
  });

  it("does not refresh existing signup evidence without bot verification", async () => {
    // arrange
    await requestJoin("eli@example.com");
    const [originalRow] = await readWaitlistEntries("eli@example.com");
    await ageConsentEvidence(originalRow!.id);

    // act
    const response = await requestJoin("eli@example.com", "");

    // assert
    const body = waitlistJoinResponseSchema.parse(await response.json());
    const rows = await readWaitlistEntries("eli@example.com");
    const [row] = rows;

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      success: false,
      error: { code: "bot_verification_failed" },
    });
    if (body.success) {
      throw new Error("Expected bot verification to reject the submission.");
    }
    expect(body.error.message.trim().length).toBeGreaterThan(0);
    expect(rows).toHaveLength(1);
    expect(row).toMatchObject({
      privacyPolicyVersion: "privacy-policy-legacy",
      marketingConsentVersion: "marketing-consent-legacy",
      marketingConsentedAt: new Date(agedConsentTimestamp),
      updatedAt: new Date(agedConsentTimestamp),
    });
  });

  it("rejects a token minted for another form", async () => {
    // arrange
    // act
    const response = await requestJoin(
      "eli@example.com",
      turnstileTokenForAction("store_acquisition"),
    );

    // assert
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: "bot_verification_failed" },
    });
  });

  it("allows the same normalized email to join a different active offer once", async () => {
    // arrange — a signup left by the campaign that ran before this one
    await seedReducedPricingSignup({
      campaignSlug: "all-bundles-launch-2",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      email: "eli@example.com",
      reducedSlot: 1,
    });

    // act
    const response = await requestJoin(" ELI@example.com ");

    // assert
    expect(response.status).toBe(201);
    const signupCount = await suite.postgres.countRows({
      tableName: "app.waitlist_entries",
      values: ["eli@example.com"],
      whereClause: "email = $1",
    });
    const activeOfferSignupCount = await suite.postgres.countRows({
      tableName: "app.waitlist_entries",
      values: ["eli@example.com", activeOffer.campaignSlug, activeOffer.plan],
      whereClause: "email = $1 and offer_slug = $2 and offer_plan = $3",
    });

    expect(signupCount).toBe(2);
    expect(activeOfferSignupCount).toBe(1);
  });

  it("rejects invalid emails before persistence", async () => {
    // arrange
    // act
    const response = await requestJoin("not-an-email");

    // assert
    const body = waitlistJoinResponseSchema.parse(await response.json());

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      success: false,
      error: { code: "invalid_email" },
    });
    if (body.success) {
      throw new Error("Expected an invalid email response.");
    }
    expect(body.error.message.trim().length).toBeGreaterThan(0);
  });

  it("rejects missing bot verification before persistence", async () => {
    // arrange
    // act
    const response = await requestJoin("eli@example.com", "");

    // assert
    const body = waitlistJoinResponseSchema.parse(await response.json());
    const rowCount = await suite.postgres.countRows({
      tableName: "app.waitlist_entries",
      values: ["eli@example.com"],
      whereClause: "email = $1",
    });

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      success: false,
      error: { code: "bot_verification_failed" },
    });
    if (body.success) {
      throw new Error("Expected bot verification to reject the submission.");
    }
    expect(body.error.message.trim().length).toBeGreaterThan(0);
    expect(rowCount).toBe(0);
  });

  it("keeps ten unconfirmed signups off the counter while each gets one link", async () => {
    // arrange
    const emails = Array.from(
      { length: WAITLIST_REDUCED_PRICING_CAP },
      (_, index) => `person-${index}@example.com`,
    );

    // act
    for (const email of emails) {
      await requestJoin(email);
    }

    // assert
    await expect
      .poll(async () => (await confirmationEmails()).length)
      .toBe(emails.length);
    const sent = await confirmationEmails();
    const homePage = visibleText(await (await requestHomePage()).text());

    expect(sent.map((email) => email.to).sort()).toEqual([...emails].sort());
    expect(
      sent.map((email) => email.text.match(CONFIRMATION_LINK_PATTERN_GLOBAL)),
    ).toEqual(emails.map(() => [expect.any(String)]));
    expect(sent.map((email) => email.text)).not.toContainEqual(
      expect.stringMatching(/\d+\s+spots?\b/),
    );
    expect(homePage).toContain("10 spots left");
  });

  it("resolves a fresh link as ready however often it is opened, changing nothing", async () => {
    // arrange
    const token = await joinAndReadToken("eli@example.com");

    // act
    const responses = [
      await requestResolution(token),
      await requestResolution(token),
      await requestResolution(token),
    ];

    // assert
    const states = await Promise.all(
      responses.map(async (response) => (await response.json()) as unknown),
    );
    const [entry] = await readWaitlistEntries("eli@example.com");

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200,
    ]);
    expect(states).toEqual([
      { state: "ready" },
      { state: "ready" },
      { state: "ready" },
    ]);
    expect(entry).toMatchObject({
      confirmedAt: null,
      pricing: "regular",
      reducedSlot: null,
    });
    expect(await readLinkStates("eli@example.com")).toEqual(["valid"]);
    expect(await sentEmailsTo("eli@example.com")).toHaveLength(1);
  });

  it("does nothing when the confirmation link's address is opened with a plain request", async () => {
    // arrange
    const token = await joinAndReadToken("eli@example.com");

    // act
    const responses = await Promise.all(
      [
        WAITLIST_CONFIRMATION_API_PATHS.confirmation,
        WAITLIST_CONFIRMATION_API_PATHS.resolution,
      ].map((path) => suite.request(new Request(suite.url(path)))),
    );

    // assert
    const [entry] = await readWaitlistEntries("eli@example.com");

    expect(responses[0]?.status).toBe(405);
    expect(responses[1]?.status).toBe(405);
    expect(entry).toMatchObject({ confirmedAt: null, pricing: "regular" });
    expect(await resolutionStateOf(token)).toBe("ready");
  });

  it("reserves a spot when a fresh link is confirmed while one is free", async () => {
    // arrange
    const token = await joinAndReadToken("eli@example.com");

    // act
    const response = await requestConfirmation(token);

    // assert
    const [entry] = await readWaitlistEntries("eli@example.com");
    const homePage = visibleText(await (await requestHomePage()).text());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ state: "reserved" });
    expect(entry).toMatchObject({ pricing: "reduced", reducedSlot: 1 });
    expect(entry?.confirmedAt).toBeInstanceOf(Date);
    expect(homePage).toContain("9 spots left");
    await expect
      .poll(async () => outcomeEmailsTo("eli@example.com"))
      .toEqual([
        expect.objectContaining({
          text: expect.stringContaining("You're in."),
        }),
      ]);
  });

  it("confirms at regular pricing with the already-full email once ten entries hold the spots", async () => {
    // arrange
    await seedEveryReducedSlot();
    const token = await joinAndReadToken("regular-pricing@example.com");

    // act
    const response = await requestConfirmation(token);

    // assert
    const [entry] = await readWaitlistEntries("regular-pricing@example.com");

    expect(await response.json()).toEqual({ state: "regular" });
    expect(entry).toMatchObject({ pricing: "regular", reducedSlot: null });
    expect(entry?.confirmedAt).toBeInstanceOf(Date);
    await expect
      .poll(async () => outcomeEmailsTo("regular-pricing@example.com"))
      .toEqual([
        expect.objectContaining({
          text: expect.stringContaining(
            "Reduced-price spots were already full.",
          ),
        }),
      ]);
  });

  it("answers the first outcome again without another spot or email when a confirmed link is pressed and opened again", async () => {
    // arrange
    const token = await joinAndReadToken("eli@example.com");
    await requestConfirmation(token);
    await expect
      .poll(async () => outcomeEmailsTo("eli@example.com"))
      .toHaveLength(1);

    // act
    const pressedAgain = await requestConfirmation(token);
    const openedAgain = await requestResolution(token);

    // assert
    expect(await pressedAgain.json()).toEqual({ state: "reserved" });
    expect(await openedAgain.json()).toEqual({ state: "reserved" });
    expect(await readReducedSlots()).toEqual([1]);
    expect(await outcomeEmailsTo("eli@example.com")).toHaveLength(1);
  });

  it("gives the last spot to exactly one of two links confirmed at the same moment", async () => {
    // arrange
    await seedReducedSlots(WAITLIST_REDUCED_PRICING_CAP - 1);
    const firstToken = await joinAndReadToken("last-one-a@example.com");
    const secondToken = await joinAndReadToken("last-one-b@example.com");

    // act
    const responses = await Promise.all([
      requestConfirmation(firstToken),
      requestConfirmation(secondToken),
    ]);

    // assert
    const states = await Promise.all(
      responses.map(
        async (response) =>
          ((await response.json()) as { state: string }).state,
      ),
    );
    const homePage = visibleText(await (await requestHomePage()).text());

    expect(states.sort()).toEqual(["regular", "reserved"]);
    expect(await readReducedSlots()).toEqual(everyReducedSlot());
    expect(homePage).toContain("This round is full");
  });

  it("fills every free slot once and confirms the rest at regular pricing in a concurrent burst", async () => {
    // arrange
    await seedReducedSlots(WAITLIST_REDUCED_PRICING_CAP - 3);
    const tokens: string[] = [];

    for (let index = 0; index < 8; index += 1) {
      tokens.push(await joinAndReadToken(`burst-${index}@example.com`));
    }

    // act
    const responses = await Promise.all(tokens.map(requestConfirmation));

    // assert
    const regularPricingCount = await suite.postgres.countRows({
      tableName: "app.waitlist_entries",
      values: [activeOffer.campaignSlug],
      whereClause:
        "offer_slug = $1 and pricing_eligibility = 'regular' and confirmed_at is not null",
    });

    expect(responses.map((response) => response.status)).toEqual(
      tokens.map(() => 200),
    );
    expect(await readReducedSlots()).toEqual(everyReducedSlot());
    expect(regularPricingCount).toBe(5);
  });

  it.each([
    ["resolution", WAITLIST_CONFIRMATION_API_PATHS.resolution],
    ["confirmation", WAITLIST_CONFIRMATION_API_PATHS.confirmation],
  ])(
    "answers invalid on the %s route for a link past its 30 days",
    async (_route, path) => {
      // arrange
      await suite.setServerClock(SIGNUP_INSTANT);
      const token = await joinAndReadToken("eli@example.com");
      await suite.setServerClock(
        new Date(SIGNUP_INSTANT.getTime() + THIRTY_DAYS),
      );

      // act
      const response = await requestTokenRoute(path, token);

      // assert
      const [entry] = await readWaitlistEntries("eli@example.com");

      expect(await response.json()).toEqual({ state: "invalid" });
      expect(entry).toMatchObject({ confirmedAt: null, pricing: "regular" });
    },
  );

  it.each([
    ["resolution", WAITLIST_CONFIRMATION_API_PATHS.resolution],
    ["confirmation", WAITLIST_CONFIRMATION_API_PATHS.confirmation],
  ])(
    "answers invalid on the %s route for a link a newer one replaced",
    async (_route, path) => {
      // arrange
      await suite.setServerClock(SIGNUP_INSTANT);
      const firstToken = await joinAndReadToken("eli@example.com");
      await suite.setServerClock(AFTER_THE_COOLDOWN);
      await requestJoin("eli@example.com");
      await expect
        .poll(async () => readLinkStates("eli@example.com"))
        .toEqual(["replaced", "valid"]);

      // act
      const response = await requestTokenRoute(path, firstToken);

      // assert
      const [entry] = await readWaitlistEntries("eli@example.com");

      expect(await response.json()).toEqual({ state: "invalid" });
      expect(entry).toMatchObject({ confirmedAt: null, pricing: "regular" });
    },
  );

  it.each([
    ["resolution", WAITLIST_CONFIRMATION_API_PATHS.resolution],
    ["confirmation", WAITLIST_CONFIRMATION_API_PATHS.confirmation],
  ])(
    "answers invalid on the %s route for a made-up token",
    async (_route, path) => {
      // arrange
      // act
      const response = await requestTokenRoute(path, "made-up-token");

      // assert
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ state: "invalid" });
    },
  );

  it("sends a fresh link to an unconfirmed email signing up again after 5 minutes", async () => {
    // arrange
    await suite.setServerClock(SIGNUP_INSTANT);
    await joinAndReadToken("eli@example.com");
    await suite.setServerClock(AFTER_THE_COOLDOWN);

    // act
    const response = await requestJoin("eli@example.com");

    // assert
    expect(await response.json()).toEqual({ success: true });
    await expect
      .poll(async () => sentEmailsTo("eli@example.com"))
      .toHaveLength(2);
    await expect
      .poll(async () => readLinkStates("eli@example.com"))
      .toEqual(["replaced", "valid"]);
  });

  it("sends nothing to an unconfirmed email signing up again within 5 minutes", async () => {
    // arrange
    await suite.setServerClock(SIGNUP_INSTANT);
    await joinAndReadToken("eli@example.com");
    await suite.setServerClock(new Date(AFTER_THE_COOLDOWN.getTime() - 1000));

    // act
    const response = await requestJoin("eli@example.com");

    // assert
    expect(await response.json()).toEqual({ success: true });
    expect(await readLinkStates("eli@example.com")).toEqual(["valid"]);
    expect(await sentEmailsTo("eli@example.com")).toHaveLength(1);
  });

  it("sends nothing and keeps the spot of a confirmed email signing up again", async () => {
    // arrange
    await joinAndConfirm("eli@example.com");
    await expect
      .poll(async () => sentEmailsTo("eli@example.com"))
      .toHaveLength(2);

    // act
    const response = await requestJoin("eli@example.com");

    // assert
    const [entry] = await readWaitlistEntries("eli@example.com");

    expect(await response.json()).toEqual({ success: true });
    expect(entry).toMatchObject({ pricing: "reduced", reducedSlot: 1 });
    expect(await readLinkStates("eli@example.com")).toEqual(["valid"]);
    expect(await sentEmailsTo("eli@example.com")).toHaveLength(2);
  });

  it("lets a signup whose confirmation email the provider rejected ask again at once", async () => {
    // arrange
    await suite.wireMock.stub(resendRejects("waitlist-confirmation:"));
    const firstResponse = await requestJoin("eli@example.com");
    await expect
      .poll(async () => readLinkStates("eli@example.com"))
      .toEqual(["undelivered"]);

    // act
    const repeatResponse = await requestJoin("eli@example.com");

    // assert
    const [entry] = await readWaitlistEntries("eli@example.com");

    expect(await firstResponse.json()).toEqual({ success: true });
    expect(await repeatResponse.json()).toEqual({ success: true });
    expect(entry).toMatchObject({ confirmedAt: null, pricing: "regular" });
    await expect
      .poll(async () => sentEmailsTo("eli@example.com"))
      .toHaveLength(2);
  });

  it("lets a signup whose confirmation email the provider failed to take ask again at once", async () => {
    // arrange
    await suite.wireMock.stub(
      resendFailsWithoutVerdict("waitlist-confirmation:"),
    );
    const firstResponse = await requestJoin("eli@example.com");
    await expect
      .poll(async () => readLinkStates("eli@example.com"))
      .toEqual(["undelivered"]);

    // act
    const repeatResponse = await requestJoin("eli@example.com");

    // assert
    const [entry] = await readWaitlistEntries("eli@example.com");

    expect(await firstResponse.json()).toEqual({ success: true });
    expect(await repeatResponse.json()).toEqual({ success: true });
    expect(entry).toMatchObject({ confirmedAt: null, pricing: "regular" });
    await expect
      .poll(async () => sentEmailsTo("eli@example.com"))
      .toHaveLength(2);
  });

  it("issues one link when the same email signs up concurrently", async () => {
    // arrange
    const email = "same-person@example.com";

    // act
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => requestJoin(email)),
    );

    // assert
    const rows = await readWaitlistEntries(email);

    expect(responses.map((response) => response.status)).toEqual(
      Array.from({ length: 5 }, () => 201),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ confirmedAt: null, pricing: "regular" });
    expect(await readLinkStates(email)).toHaveLength(1);
  });

  it("keeps a confirmed email's reduced slot when it resubmits concurrently", async () => {
    // arrange
    const email = "same-person@example.com";

    await joinAndConfirm("first-person@example.com");
    await joinAndConfirm(email);

    // act
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => requestJoin(email)),
    );

    // assert
    const rows = await readWaitlistEntries(email);

    expect(responses.map((response) => response.status)).toEqual(
      Array.from({ length: 5 }, () => 201),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ pricing: "reduced", reducedSlot: 2 });
  });

  it("gives a confirmation the lowest free reduced slot", async () => {
    // arrange
    await seedReducedPricingSignup({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      email: "second-slot@example.com",
      reducedSlot: 2,
    });

    // act
    await joinAndConfirm("newcomer@example.com");

    // assert
    const [row] = await readWaitlistEntries("newcomer@example.com");

    expect(row).toMatchObject({ pricing: "reduced", reducedSlot: 1 });
  });

  it("rejects a write that skips the lock and takes an already taken reduced slot", async () => {
    // arrange
    await joinAndConfirm("slot-holder@example.com");

    // act
    const write = insertEntryDirectly({
      email: "lock-skipper@example.com",
      pricing: "reduced",
      reducedSlot: 1,
    });

    // assert
    await expect(write).rejects.toMatchObject({
      code: "23505",
      constraint: "waitlist_entries_offer_reduced_slot_unique",
    });
  });

  it("accepts the last reduced slot and rejects a slot beyond the reduced pricing cap", async () => {
    // arrange
    const lastSlot = WAITLIST_REDUCED_PRICING_CAP;

    // act
    const [lastSlotWrite] = await Promise.allSettled([
      insertEntryDirectly({
        email: "last-slot@example.com",
        pricing: "reduced",
        reducedSlot: lastSlot,
      }),
    ]);
    const [beyondCapWrite] = await Promise.allSettled([
      insertEntryDirectly({
        email: "beyond-cap@example.com",
        pricing: "reduced",
        reducedSlot: lastSlot + 1,
      }),
    ]);

    // assert
    expect(lastSlotWrite).toEqual({ status: "fulfilled", value: undefined });
    expect(beyondCapWrite).toMatchObject({
      status: "rejected",
      reason: {
        code: "23514",
        constraint: "waitlist_entries_reduced_slot_range",
      },
    });
  });

  it("rejects a reduced price entry without a slot", async () => {
    // arrange
    // act
    const write = insertEntryDirectly({
      email: "slotless@example.com",
      pricing: "reduced",
      reducedSlot: null,
    });

    // assert
    await expect(write).rejects.toMatchObject({
      code: "23514",
      constraint: "waitlist_entries_reduced_slot_matches_pricing",
    });
  });

  it("confirms at regular pricing when a writer that skipped the lock takes the slot this confirmation chose", async () => {
    // arrange
    const token = await joinAndReadToken("visitor@example.com");
    const lockSkipper = await suite.postgres.beginTransaction();

    await lockSkipper.executeSql(
      directInsert({
        email: "lock-skipper@example.com",
        pricing: "reduced",
        reducedSlot: 1,
      }),
    );

    // act
    const pendingResponse = requestConfirmation(token);

    await waitForAWriteBlockedOnTheOpenTransaction();
    await lockSkipper.commit();
    const response = await pendingResponse;

    // assert
    const [row] = await readWaitlistEntries("visitor@example.com");

    expect(await response.json()).toEqual({ state: "regular" });
    expect(row).toMatchObject({ pricing: "regular", reducedSlot: null });
    expect(row?.confirmedAt).toBeInstanceOf(Date);
  });

  it("refreshes consent when a write that skipped the lock registers the same email first", async () => {
    // arrange
    const lockSkipper = await suite.postgres.beginTransaction();

    await lockSkipper.executeSql(
      directInsert({
        consentVersion: "legacy",
        email: "visitor@example.com",
        pricing: "regular",
        reducedSlot: null,
      }),
    );

    // act
    const pendingResponse = requestJoin("visitor@example.com");

    await waitForAWriteBlockedOnTheOpenTransaction();
    await lockSkipper.commit();
    const response = await pendingResponse;

    // assert
    const body = waitlistJoinResponseSchema.parse(await response.json());
    const rows = await readWaitlistEntries("visitor@example.com");

    expect(response.status).toBe(201);
    expect(body).toEqual({ success: true });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      pricing: "regular",
      reducedSlot: null,
      privacyPolicyVersion: PRIVACY_POLICY_VERSION,
      marketingConsentVersion: WAITLIST_MARKETING_CONSENT_VERSION,
    });
  });

  it("treats an entry created before email confirmation as confirmed with its spot", async () => {
    // arrange
    await insertEntryDirectly({
      email: "early@example.com",
      pricing: "reduced",
      reducedSlot: 1,
    });

    // act
    const response = await requestJoin("early@example.com");

    // assert
    const [entry] = await readWaitlistEntries("early@example.com");
    const homePage = visibleText(await (await requestHomePage()).text());

    expect(await response.json()).toEqual({ success: true });
    expect(entry).toMatchObject({ pricing: "reduced", reducedSlot: 1 });
    expect(entry?.confirmedAt).toBeInstanceOf(Date);
    expect(homePage).toContain("9 spots left");
    expect(await readLinkStates("early@example.com")).toEqual([]);
  });

  it("still resolves and confirms a link while waiting list mode is off", async () => {
    // arrange
    const token = await joinAndReadToken("eli@example.com");
    await switchWaitlistModeOff();

    // act
    const resolution = await requestResolution(token);
    const confirmation = await requestConfirmation(token);

    // assert
    expect(await resolution.json()).toEqual({ state: "ready" });
    expect(await confirmation.json()).toEqual({ state: "reserved" });
  });

  it.each([7, 9])(
    "shows the waitlist pill without a count on the pricing page after %i confirmed signups",
    async (signupCount) => {
      // arrange
      await joinAsManyPeople(signupCount);

      // act
      const response = await requestPricingPage();

      // assert
      const document = visibleText(await response.text());

      expect(response.status).toBe(200);
      expect(document).toContain(WAITLIST_PRICING_LABEL);
      expect(document).not.toContain("spots left");
    },
  );

  it("drops the pill and asks for the email on the pricing page once reduced pricing is taken", async () => {
    // arrange
    await joinAsManyPeople(WAITLIST_REDUCED_PRICING_CAP);

    // act
    const response = await requestPricingPage();

    // assert
    const document = visibleText(await response.text());

    expect(response.status).toBe(200);
    expect(document).not.toContain(WAITLIST_PRICING_LABEL);
    expect(document).not.toContain("spots left");
    expect(document).toContain(FIRST_TO_KNOW_SENTENCE);
  });

  it.each([
    [7, "3 spots left"],
    [9, "1 spot left"],
    [10, "This round is full"],
  ])(
    "shows the spots left on the home page after %i confirmed signups",
    async (signupCount, counter) => {
      // arrange
      await joinAsManyPeople(signupCount);

      // act
      const response = await requestHomePage();

      // assert
      const document = visibleText(await response.text());

      expect(response.status).toBe(200);
      expect(document).toContain(counter);
      expect(document).not.toContain("of 10");
    },
  );

  it("keeps a regular confirmation at regular pricing after reduced capacity reopens", async () => {
    // arrange
    await seedEveryReducedSlot();
    await joinAndConfirm("regular-pricing@example.com");
    await suite.postgres.executeSql({
      sql: `
        delete from app.waitlist_entries
        where email = $1 and offer_slug = $2 and pricing_eligibility = 'reduced'
      `,
      values: ["person-1@example.com", activeOffer.campaignSlug],
    });

    // act
    const duplicateResponse = await requestJoin(
      " REGULAR-PRICING@example.com ",
    );

    // assert
    const body = waitlistJoinResponseSchema.parse(
      await duplicateResponse.json(),
    );
    const [entry] = await readWaitlistEntries("regular-pricing@example.com");

    expect(duplicateResponse.status).toBe(201);
    expect(body).toEqual({ success: true });
    expect(entry).toMatchObject({ pricing: "regular", reducedSlot: null });
  });
});

async function requestJoin(
  email: string,
  turnstileToken: string = waitlistSubmissionToken,
): Promise<Response> {
  const body = new URLSearchParams({ email });

  if (turnstileToken) {
    body.set("cf-turnstile-response", turnstileToken);
  }

  return suite.request(
    new Request(suite.url("/api/waitlist"), {
      body,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      method: "POST",
    }),
  );
}

async function requestJoinFromAd(
  email: string,
  tags: Partial<Record<keyof AdSourceRow, string>>,
): Promise<Response> {
  return suite.request(
    new Request(suite.url("/api/waitlist"), {
      body: new URLSearchParams({
        "cf-turnstile-response": waitlistSubmissionToken,
        email,
        ...tags,
      }),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      method: "POST",
    }),
  );
}

async function readAdSources(email: string): Promise<AdSourceRow[]> {
  return suite.postgres.queryRows<AdSourceRow>({
    sql: `
      select utm_source, utm_medium, utm_campaign, utm_content, utm_term
      from app.waitlist_entries
      where email = $1
    `,
    values: [email],
  });
}

async function requestJoinThroughTlsProxy(email: string): Promise<Response> {
  return suite.request(
    new Request(suite.url("/api/waitlist.data"), {
      body: new URLSearchParams({
        "cf-turnstile-response": waitlistSubmissionToken,
        email,
      }),
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        origin: `https://${PUBLIC_HOST}`,
        "sec-fetch-site": "same-origin",
        // fetch cannot replace Host, whose port the server would otherwise
        // keep, so the forwarded host names the port a proxy leaves implicit.
        "x-forwarded-host": `${PUBLIC_HOST}:443`,
        "x-forwarded-proto": "https",
      },
      method: "POST",
    }),
  );
}

async function requestHomePage(): Promise<Response> {
  return suite.request(new Request(suite.url("/")));
}

async function requestPricingPage(): Promise<Response> {
  return suite.request(new Request(suite.url("/pricing")));
}

async function joinAsManyPeople(signupCount: number): Promise<void> {
  for (let index = 0; index < signupCount; index += 1) {
    await joinAndConfirm(`person-${index}@example.com`);
  }
}

async function switchWaitlistModeOn(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `
      update app.feature_flags
      set enabled = true, updated_at = now()
      where name = $1
    `,
    values: ["WAITLIST_MODE"],
  });
}

async function switchWaitlistModeOff(): Promise<void> {
  await suite.postgres.executeSql({
    sql: `
      update app.feature_flags
      set enabled = false, updated_at = now()
      where name = $1
    `,
    values: ["WAITLIST_MODE"],
  });
}

async function readWaitlistEntries(email: string): Promise<WaitlistEntryRow[]> {
  return suite.postgres.queryRows<WaitlistEntryRow>({
    sql: `
      select
        id,
        email,
        offer_slug as "campaignSlug",
        offer_plan as "offerPlan",
        pricing_eligibility as "pricing",
        reduced_slot as "reducedSlot",
        privacy_policy_version as "privacyPolicyVersion",
        marketing_consent_version as "marketingConsentVersion",
        marketing_consented_at as "marketingConsentedAt",
        created_at as "createdAt",
        updated_at as "updatedAt",
        confirmed_at as "confirmedAt"
      from app.waitlist_entries
      where email = $1 and offer_slug = $2
    `,
    values: [email, activeOffer.campaignSlug],
  });
}

async function ageConsentEvidence(entryId: number): Promise<void> {
  await suite.postgres.executeSql({
    sql: `
      update app.waitlist_entries
      set privacy_policy_version = $1,
        marketing_consent_version = $2,
        marketing_consented_at = $3,
        updated_at = $3
      where id = $4
    `,
    values: [
      "privacy-policy-legacy",
      "marketing-consent-legacy",
      agedConsentTimestamp,
      entryId,
    ],
  });
}

async function seedReducedPricingSignup(options: {
  campaignSlug?: string;
  createdAt: Date;
  email: string;
  reducedSlot: number;
}): Promise<void> {
  await suite.postgres.executeSql({
    sql: `
      insert into app.waitlist_entries (
        email,
        offer_slug,
        offer_plan,
        pricing_eligibility,
        reduced_slot,
        privacy_policy_version,
        marketing_consent_version,
        marketing_consented_at,
        created_at,
        updated_at
      )
      values ($1, $2, $3, 'reduced', $4, $5, $6, $7, $7, $7)
    `,
    values: [
      options.email,
      options.campaignSlug ?? activeOffer.campaignSlug,
      activeOffer.plan,
      options.reducedSlot,
      PRIVACY_POLICY_VERSION,
      WAITLIST_MARKETING_CONSENT_VERSION,
      options.createdAt,
    ],
  });
}

async function readReducedSlots(): Promise<number[]> {
  const rows = await suite.postgres.queryRows<{ reducedSlot: number }>({
    sql: `
      select reduced_slot as "reducedSlot"
      from app.waitlist_entries
      where offer_slug = $1 and pricing_eligibility = 'reduced'
      order by reduced_slot
    `,
    values: [activeOffer.campaignSlug],
  });

  return rows.map((row) => row.reducedSlot);
}

function everyReducedSlot(): number[] {
  return Array.from(
    { length: WAITLIST_REDUCED_PRICING_CAP },
    (_, index) => index + 1,
  );
}

type DirectEntry = {
  consentVersion?: string;
  email: string;
  pricing: WaitlistSignupPricing;
  reducedSlot: number | null;
};

function directInsert(entry: DirectEntry): {
  sql: string;
  values: readonly unknown[];
} {
  return {
    sql: `
      insert into app.waitlist_entries (
        email,
        offer_slug,
        offer_plan,
        pricing_eligibility,
        reduced_slot,
        privacy_policy_version,
        marketing_consent_version,
        marketing_consented_at,
        updated_at
      )
      values ($1, $2, $3, $4, $5, $6, $7, now(), now())
    `,
    values: [
      entry.email,
      activeOffer.campaignSlug,
      activeOffer.plan,
      entry.pricing,
      entry.reducedSlot,
      entry.consentVersion ?? PRIVACY_POLICY_VERSION,
      entry.consentVersion ?? WAITLIST_MARKETING_CONSENT_VERSION,
    ],
  };
}

async function insertEntryDirectly(entry: DirectEntry): Promise<void> {
  await suite.postgres.executeSql(directInsert(entry));
}

async function waitForAWriteBlockedOnTheOpenTransaction(): Promise<void> {
  await expect
    .poll(async () =>
      suite.postgres.countRows({
        tableName: "pg_locks",
        values: [],
        whereClause: "not granted",
      }),
    )
    .toBeGreaterThan(0);
}

function visibleText(document: string): string {
  return document.replace(/<[^>]*>/g, "");
}

async function requestTokenRoute(
  path: string,
  token: string,
): Promise<Response> {
  return suite.request(
    new Request(suite.url(path), {
      body: JSON.stringify({ token }),
      headers: { "content-type": "application/json" },
      method: "POST",
    }),
  );
}

async function requestResolution(token: string): Promise<Response> {
  return requestTokenRoute(WAITLIST_CONFIRMATION_API_PATHS.resolution, token);
}

async function requestConfirmation(token: string): Promise<Response> {
  return requestTokenRoute(WAITLIST_CONFIRMATION_API_PATHS.confirmation, token);
}

async function resolutionStateOf(token: string): Promise<unknown> {
  const response = await requestResolution(token);

  return ((await response.json()) as { state: unknown }).state;
}

async function sentEmailsTo(email: string): Promise<SentEmail[]> {
  return (await suite.sentEmails()).filter((sent) => sent.to === email);
}

async function confirmationEmails(): Promise<SentEmail[]> {
  return (await suite.sentEmails()).filter(
    (sent) => sent.subject === CONFIRMATION_EMAIL_SUBJECT,
  );
}

async function outcomeEmailsTo(email: string): Promise<SentEmail[]> {
  return (await sentEmailsTo(email)).filter(
    (sent) => sent.subject !== CONFIRMATION_EMAIL_SUBJECT,
  );
}

async function joinAndReadToken(email: string): Promise<string> {
  const sentBefore = (await sentEmailsTo(email)).length;

  await requestJoin(email);

  return vi.waitFor(async () => {
    const sent = await sentEmailsTo(email);
    const token = CONFIRMATION_LINK_PATTERN.exec(sent.at(-1)?.text ?? "")?.[1];

    if (sent.length === sentBefore || !token) {
      throw new Error(`No confirmation email reached ${email} yet.`);
    }

    return token;
  });
}

async function joinAndConfirm(email: string): Promise<void> {
  const response = await requestConfirmation(await joinAndReadToken(email));

  if (response.status !== 200) {
    throw new Error(`Confirming ${email} answered ${response.status}.`);
  }
}

async function seedReducedSlots(slotCount: number): Promise<void> {
  for (let slot = 1; slot <= slotCount; slot += 1) {
    await seedReducedPricingSignup({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      email: `person-${slot}@example.com`,
      reducedSlot: slot,
    });
  }
}

async function seedEveryReducedSlot(): Promise<void> {
  await seedReducedSlots(WAITLIST_REDUCED_PRICING_CAP);
}

async function readLinkStates(email: string): Promise<string[]> {
  const rows = await suite.postgres.queryRows<{ state: string }>({
    sql: `
      select link.state
      from app.waitlist_confirmation_links link
      join app.waitlist_entries entry on entry.id = link.entry_id
      where entry.email = $1 and entry.offer_slug = $2
      order by link.created_at
    `,
    values: [email, activeOffer.campaignSlug],
  });

  return rows.map((row) => row.state);
}
