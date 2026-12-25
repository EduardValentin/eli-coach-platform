import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ApiIntegrationTestSuite } from "~integration-test-config/api-integration-test-suite";

const DASHBOARD_ORIGIN = "http://susanoo-ops.longhair-eagle.ts.net:3001";
const WEBSITE_ID = "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b";
const RECORDABLE_PAGES = ["/", "/pricing", "/book", "/store", "/store/x"];

describe("framing of public pages by the analytics dashboard", () => {
  const suite = new ApiIntegrationTestSuite({
    environment: {
      VISITOR_ANALYTICS_DASHBOARD_ORIGIN: DASHBOARD_ORIGIN,
      VISITOR_ANALYTICS_WEBSITE_ID: WEBSITE_ID,
    },
  });

  beforeAll(async () => {
    await suite.start();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it.each(RECORDABLE_PAGES)("is allowed on %s", async (path) => {
    // arrange, act
    const response = await suite.request(new Request(suite.url(path)));

    // assert
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      `frame-ancestors 'self' ${DASHBOARD_ORIGIN}`,
    );
  });

  it.each(["/store/download", "/select-bundle", "/checkout/complete"])(
    "is not allowed on %s",
    async (path) => {
      // arrange, act
      const response = await suite.request(new Request(suite.url(path)));

      // assert
      expect(response.headers.has("Content-Security-Policy")).toBe(false);
    },
  );

  it("is not named on a data request", async () => {
    // arrange, act
    const response = await suite.request(new Request(suite.url("/_.data")));

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.has("Content-Security-Policy")).toBe(false);
  });

  it("keeps the dashboard address out of the page", async () => {
    // arrange, act
    const response = await suite.request(new Request(suite.url("/")));

    // assert
    expect(await response.text()).not.toContain(DASHBOARD_ORIGIN);
  });
});

describe.each([
  {
    missing: "dashboard origin",
    environment: {
      VISITOR_ANALYTICS_DASHBOARD_ORIGIN: "",
      VISITOR_ANALYTICS_WEBSITE_ID: WEBSITE_ID,
    },
  },
  {
    missing: "website id",
    environment: {
      VISITOR_ANALYTICS_DASHBOARD_ORIGIN: DASHBOARD_ORIGIN,
      VISITOR_ANALYTICS_WEBSITE_ID: "",
    },
  },
])("framing of public pages without a $missing", ({ environment }) => {
  const suite = new ApiIntegrationTestSuite({ environment });

  beforeAll(async () => {
    await suite.start();
  });

  afterAll(async () => {
    await suite.stop();
  });

  it.each(RECORDABLE_PAGES)("is not allowed on %s", async (path) => {
    // arrange, act
    const response = await suite.request(new Request(suite.url(path)));

    // assert
    expect(response.headers.get("Content-Type")).toContain("text/html");
    expect(response.headers.has("Content-Security-Policy")).toBe(false);
  });
});
