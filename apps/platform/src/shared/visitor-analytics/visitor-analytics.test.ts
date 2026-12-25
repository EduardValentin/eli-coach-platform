import { describe, expect, it } from "vitest";

import {
  buildRecordingFrameAncestors,
  buildVisitorAnalyticsConfig,
} from "./visitor-analytics";

const WEBSITE_ID = "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b";
const DASHBOARD_ORIGIN = "http://dashboard.example:3001";

describe("visitor analytics configuration", () => {
  it.each([
    {
      appBasePath: "/",
      scriptSrc: "/_va/script.js",
      recorderSrc: "/_va/recorder.js",
    },
    {
      appBasePath: "/eli-coach-platform",
      scriptSrc: "/eli-coach-platform/_va/script.js",
      recorderSrc: "/eli-coach-platform/_va/recorder.js",
    },
    {
      appBasePath: "/eli-coach-platform/",
      scriptSrc: "/eli-coach-platform/_va/script.js",
      recorderSrc: "/eli-coach-platform/_va/recorder.js",
    },
  ])(
    "serves the scripts from $scriptSrc and $recorderSrc under $appBasePath",
    ({ appBasePath, scriptSrc, recorderSrc }) => {
      // arrange, act
      const config = buildVisitorAnalyticsConfig({
        websiteId: WEBSITE_ID,
        appBasePath,
      });

      // assert
      expect(config).toEqual({
        websiteId: WEBSITE_ID,
        scriptSrc,
        recorderSrc,
      });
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

describe("the framing permission of recordable pages", () => {
  it("names the site itself and the dashboard", () => {
    expect(
      buildRecordingFrameAncestors({
        dashboardOrigin: DASHBOARD_ORIGIN,
        websiteId: WEBSITE_ID,
      }),
    ).toBe(`frame-ancestors 'self' ${DASHBOARD_ORIGIN}`);
  });

  it.each([
    { missing: "dashboard origin", websiteId: WEBSITE_ID },
    { missing: "website id", dashboardOrigin: DASHBOARD_ORIGIN },
  ])("is absent without a $missing", ({ dashboardOrigin, websiteId }) => {
    expect(
      buildRecordingFrameAncestors({ dashboardOrigin, websiteId }),
    ).toBeNull();
  });
});
