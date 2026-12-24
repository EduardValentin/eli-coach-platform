import { describe, expect, it } from "vitest";

import { buildVisitorAnalyticsConfig } from "./visitor-analytics";

const WEBSITE_ID = "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b";

describe("visitor analytics configuration", () => {
  it.each([
    { appBasePath: "/", scriptSrc: "/_va/script.js" },
    {
      appBasePath: "/eli-coach-platform",
      scriptSrc: "/eli-coach-platform/_va/script.js",
    },
    {
      appBasePath: "/eli-coach-platform/",
      scriptSrc: "/eli-coach-platform/_va/script.js",
    },
  ])(
    "serves the script from $scriptSrc under $appBasePath",
    ({ appBasePath, scriptSrc }) => {
      // arrange, act
      const config = buildVisitorAnalyticsConfig({
        websiteId: WEBSITE_ID,
        appBasePath,
      });

      // assert
      expect(config).toEqual({ websiteId: WEBSITE_ID, scriptSrc });
    },
  );

  it("is off without a website id", () => {
    // arrange, act
    const config = buildVisitorAnalyticsConfig({
      websiteId: undefined,
      appBasePath: "/",
    });

    // assert
    expect(config).toBeNull();
  });
});
