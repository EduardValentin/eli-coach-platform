import { loadRuntimeEnvironment } from "~/composition-root/runtime-environment";
import { CLERK_TEST_ENVIRONMENT } from "~test-support/index";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RouterContextProvider } from "react-router";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import {
  subscriptionsContext,
  waitlistContext,
} from "~/bounded-contexts/sales/public/request-context";

import {
  createPlatformContainer,
  type PlatformContainer,
} from "./container.server";
import { createRequestArgs } from "~/composition-root/test-support/request-args";

const storeAssetRoot = mkdtempSync(
  join(tmpdir(), "eli-coach-store-assets-container-unit-"),
);
const clientResourceRoot = mkdtempSync(
  join(tmpdir(), "eli-coach-client-resources-container-unit-"),
);
const exerciseVideoRoot = mkdtempSync(
  join(tmpdir(), "eli-coach-exercise-videos-container-unit-"),
);
const recipePhotoRoot = mkdtempSync(
  join(tmpdir(), "eli-coach-recipe-photos-container-unit-"),
);

function createRuntimeEnvironmentWithoutDatabase(
  settings: Record<string, string> = {},
) {
  return loadRuntimeEnvironment({
    APP_NAME: "eli-coach-platform",
    ...CLERK_TEST_ENVIRONMENT,
    ENVIRONMENT: "local",
    NODE_ENV: "development",
    PUBLIC_APP_URL: "https://eli.example",
    STORE_ASSET_ROOT: storeAssetRoot,
    CLIENT_RESOURCE_ROOT: clientResourceRoot,
    EXERCISE_VIDEO_ROOT: exerciseVideoRoot,
    RECIPE_PHOTO_ROOT: recipePhotoRoot,
    ...settings,
  });
}

function stubProcessEnvironmentWithoutDatabase() {
  for (const [name, value] of Object.entries({
    APP_NAME: "eli-coach-platform",
    ...CLERK_TEST_ENVIRONMENT,
    ENVIRONMENT: "local",
    NODE_ENV: "development",
    PUBLIC_APP_URL: "https://eli.example",
    STORE_ASSET_ROOT: storeAssetRoot,
    CLIENT_RESOURCE_ROOT: clientResourceRoot,
    EXERCISE_VIDEO_ROOT: exerciseVideoRoot,
    RECIPE_PHOTO_ROOT: recipePhotoRoot,
  })) {
    vi.stubEnv(name, value);
  }
  vi.resetModules();
}

async function salesContextOf(
  container: PlatformContainer,
): Promise<RouterContextProvider> {
  const context = new RouterContextProvider();
  await container.sales.middleware(
    {
      context,
      request: new Request("https://eli.example/"),
      params: {},
    } as never,
    async () => new Response(null),
  );
  return context;
}

describe("platform container", () => {
  afterAll(async () => {
    await rm(storeAssetRoot, { force: true, recursive: true });
    await rm(clientResourceRoot, { force: true, recursive: true });
    await rm(exerciseVideoRoot, { force: true, recursive: true });
    await rm(recipePhotoRoot, { force: true, recursive: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("is composed without database configuration", () => {
    // arrange
    const runtimeEnvironment = createRuntimeEnvironmentWithoutDatabase();

    // act
    const composeContainer = () =>
      createPlatformContainer({ runtimeEnvironment });

    // assert
    expect(composeContainer).not.toThrow();
  });

  it("answers bot detection configuration without a database", () => {
    // arrange
    const container = createPlatformContainer({
      runtimeEnvironment: createRuntimeEnvironmentWithoutDatabase(),
    });

    // act
    const botDetectionConfig = container.platform.botDetection;

    // assert
    expect(botDetectionConfig).toEqual({
      provider: "static",
      token: "XXXX.DUMMY.TOKEN.XXXX",
    });
  });

  it("answers the visitor analytics configuration from the environment", () => {
    // arrange
    const container = createPlatformContainer({
      runtimeEnvironment: createRuntimeEnvironmentWithoutDatabase({
        APP_BASE_PATH: "/eli-coach-platform",
        VISITOR_ANALYTICS_WEBSITE_ID: "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b",
      }),
    });

    // act
    const visitorAnalyticsConfig = container.platform.visitorAnalytics;

    // assert
    expect(visitorAnalyticsConfig).toEqual({
      websiteId: "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b",
      scriptSrc: "/eli-coach-platform/_va/script.js",
      recorderSrc: "/eli-coach-platform/_va/recorder.js",
    });
  });

  it("answers the visitor analytics dashboard origin from the environment", () => {
    // arrange
    const container = createPlatformContainer({
      runtimeEnvironment: createRuntimeEnvironmentWithoutDatabase({
        VISITOR_ANALYTICS_DASHBOARD_ORIGIN: "http://dashboard.example:3001",
      }),
    });

    // act
    const dashboardOrigin = container.platform.visitorAnalyticsDashboardOrigin;

    // assert
    expect(dashboardOrigin).toBe("http://dashboard.example:3001");
  });

  it("creates the request-scoped container once", async () => {
    // arrange
    stubProcessEnvironmentWithoutDatabase();
    const { getPlatformContainer } = await import("./container.server");

    // act
    const container = getPlatformContainer();
    const sameContainer = getPlatformContainer();

    // assert
    expect(sameContainer).toBe(container);
  });

  it("starts scheduled work once, however often the started container is asked for", async () => {
    // arrange
    vi.useFakeTimers();
    stubProcessEnvironmentWithoutDatabase();
    const { startedPlatformContainer } = await import("./container.server");
    const timersBefore = vi.getTimerCount();

    // act
    startedPlatformContainer();
    const timersAfterTheFirstCall = vi.getTimerCount();
    startedPlatformContainer();
    startedPlatformContainer();

    // assert
    expect(timersAfterTheFirstCall).toBeGreaterThan(timersBefore);
    expect(vi.getTimerCount()).toBe(timersAfterTheFirstCall);
  });

  it("answers the waitlist snapshot without a database", async () => {
    // arrange
    const container = createPlatformContainer({
      runtimeEnvironment: createRuntimeEnvironmentWithoutDatabase(),
    });
    const context = await salesContextOf(container);

    // act
    const waitlist = await context
      .get(waitlistContext)
      .waitlistController.getWaitlist();

    // assert
    expect(waitlist).toMatchObject({
      reducedPricingPlaces: null,
      enabled: true,
    });
  });

  it("closes subscriptions when the sales mode cannot be read without a database", async () => {
    // arrange
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const container = createPlatformContainer({
      runtimeEnvironment: createRuntimeEnvironmentWithoutDatabase(),
    });
    const context = await salesContextOf(container);

    // act
    const confirmation = context
      .get(subscriptionsContext)
      .checkoutsController.loadConfirmation(
        createRequestArgs({
          request: new Request(
            "https://eli.example/checkout/complete?session=cs_test_1",
          ),
        }),
      );

    // assert
    await expect(confirmation).rejects.toMatchObject({ status: 404 });
  });
});
