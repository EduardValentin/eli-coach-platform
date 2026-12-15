import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";
import {
  CLIENT_SESSION,
  COACH_SESSION,
  PlatformRig,
} from "~integration-test-config/platform-rig";
import {
  textNodesOf,
  visibleDocument,
} from "~integration-test-config/rendered-page";
import { SubscriptionsJourney } from "~integration-test-config/subscriptions-journey";

const suite = new ApiIntegrationTestSuite();
const rig = new PlatformRig(suite);
const sales = new SubscriptionsJourney(rig);

const PROMOS_PAGE = "/coach/promos";

describe("coach promo sign-ups page integration", () => {
  beforeAll(async () => {
    process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID = COACH_SESSION.subjectId;
    await suite.start();
  });

  beforeEach(async () => {
    await rig.switchWaitlistModeOn();
    await rig.provisionCoach();
  });

  afterEach(async () => {
    await suite.reset();
  });

  afterAll(async () => {
    await suite.stop();
    delete process.env.BOOTSTRAP_COACH_AUTH_SUBJECT_ID;
  });

  it("lists sign-ups newest first with their status", async () => {
    // arrange
    await sales.joinWaitlistAndConfirm("ana@example.com");
    await sales.joinWaitlistWithoutConfirming("bea@example.com");

    // act
    const response = await rig.requestAs(COACH_SESSION, PROMOS_PAGE);

    // assert
    const texts = textNodesOf(await visibleDocument(response));

    expect(response.status).toBe(200);
    expect(texts).toContain("Promo sign-ups");
    expect(texts).toContain("Launch waitlist");
    expect(texts).toContain("Reduced price");
    expect(texts).toContain("Not confirmed");
    expect(texts.indexOf("bea@example.com")).toBeLessThan(
      texts.indexOf("ana@example.com"),
    );
    expect(texts).toContain("2 sign-ups");
  });

  it("says nobody signed up yet", async () => {
    // arrange, act
    const response = await rig.requestAs(COACH_SESSION, PROMOS_PAGE);

    // assert
    const texts = textNodesOf(await visibleDocument(response));

    expect(response.status).toBe(200);
    expect(texts).toContain("No promo sign-ups yet");
    expect(texts).toEqual(
      expect.arrayContaining(["Email", "Promo", "Signed up", "Status"]),
    );
  });

  it("refuses a signed-in client", async () => {
    // arrange
    await rig.provisionClient();

    // act
    const response = await rig.requestAs(CLIENT_SESSION, PROMOS_PAGE);

    // assert
    expect(response.status).toBe(403);
  });

  it("sends an anonymous visitor to sign in", async () => {
    // arrange, act
    const response = await suite.request(new Request(suite.url(PROMOS_PAGE)));

    // assert
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      `https://evoa.fit/sign-in?redirect_url=${encodeURIComponent("https://localhost:3000/coach/promos")}`,
    );
  });

  it("never says waitlist on the page chrome", async () => {
    // arrange
    await sales.joinWaitlistAndConfirm("ana@example.com");

    // act
    const response = await rig.requestAs(COACH_SESSION, PROMOS_PAGE);

    // assert
    const page = await visibleDocument(response);
    const chrome = [
      elementTextsOf(page, "title"),
      elementTextsOf(page, "h1"),
      elementTextsOf(page, "a"),
      textNodesOf(page).filter(
        (text) => text === "Everyone who signed up for a promo.",
      ),
    ].flat();

    expect(chrome).toContain("Promo sign-ups | Evoa");
    expect(chrome).toContain("Promos");
    expect(chrome.join(" ").toLowerCase()).not.toContain("waitlist");
  });
});

function elementTextsOf(page: string, tag: string): string[] {
  return [
    ...page.matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "g")),
  ].map(([, content = ""]) => content.replace(/<[^>]+>/g, "").trim());
}
