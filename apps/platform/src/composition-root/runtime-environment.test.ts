import { resolveFeatureFlagOverridesMode } from "~/bounded-contexts/operations/feature-flags/config.server";
import {
  loadRuntimeEnvironment,
  type RuntimeEnvironment,
} from "~/composition-root/runtime-environment";
import {
  buildPostgresConnectionString,
  resolveRuntimeDatabaseConnection,
} from "~/shared/database/connection";
import { buildRedirectPath } from "~/shared/http/base-path";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { CLERK_TEST_ENVIRONMENT } from "~test-support/index";
import { describe, expect, it } from "vitest";

const TEST_CLERK_WEBHOOK_SIGNING_SECRET = "whsec_test1234567890abcdef";
const STRIPE_TEST_ENVIRONMENT = {
  PAYMENTS_PROVIDER: "stripe",
  STRIPE_SECRET_KEY: "sk_test_payments",
  STRIPE_WEBHOOK_SIGNING_SECRET: "whsec_payments",
} as const;
const FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT = {
  CLIENT_MEDIA_PROVIDER: "filesystem",
  CLIENT_MEDIA_ROOT: "/srv/client-media",
  CLIENT_MEDIA_KEY: "q83vEjRWeJCrze8SNFZ4kKvN7xI0VniQq83vEjRWeJA=",
  CLIENT_MEDIA_KEY_ID: "test-1",
} as const;

function buildEnvironment(
  overrides: Parameters<typeof loadRuntimeEnvironment>[0] = {},
): NodeJS.ProcessEnv {
  return {
    APP_NAME: "eli-coach-platform",
    ...CLERK_TEST_ENVIRONMENT,
    DATABASE_HOST: "127.0.0.1",
    DATABASE_NAME: "eli_coach_platform",
    DATABASE_PASSWORD: "app-password",
    DATABASE_PORT: "55437",
    DATABASE_USER: "app-user",
    ENVIRONMENT: "test",
    NODE_ENV: "test",
    PORT: "3000",
    PUBLIC_APP_URL: "https://evoa.fit",
    STORE_ASSET_ROOT: "/tmp/eli-coach-store-assets-test",
    CLIENT_RESOURCE_ROOT: "/tmp/eli-coach-client-resources-test",
    EXERCISE_VIDEO_ROOT: "/tmp/eli-coach-exercise-videos-test",
    RECIPE_PHOTO_ROOT: "/tmp/eli-coach-recipe-photos-test",
    ...overrides,
  };
}

describe("runtime environment", () => {
  const loadTestRuntimeEnvironment = (
    overrides: Parameters<typeof loadRuntimeEnvironment>[0] = {},
  ) => loadRuntimeEnvironment(buildEnvironment(overrides));

  it.each(["/", "/eli-coach-platform", "/eli-coach-platform/", "/a/b-c_d.e~f"])(
    "accepts %s as the URL prefix",
    (appBasePath) => {
      // arrange, act
      const environment = loadTestRuntimeEnvironment({
        APP_BASE_PATH: appBasePath,
      });

      // assert
      expect(environment.APP_BASE_PATH).toBe(appBasePath);
    },
  );

  it.each([
    "eli-coach-platform",
    "//evil.example",
    "https://evil.example",
    "/eli;Domain=evil.example",
    '/eli"onload',
    "/eli coach",
    "/eli//coach",
  ])("refuses %s as the URL prefix", (appBasePath) => {
    // arrange
    const load = () =>
      loadTestRuntimeEnvironment({ APP_BASE_PATH: appBasePath });

    // act, assert
    expect(load).toThrow("APP_BASE_PATH");
  });

  it("loads the visitor analytics website id", () => {
    // arrange
    const websiteId = "6f1c2c1e-3b0a-4d58-9a51-0c7a5f1d2e3b";

    // act
    const environment = loadTestRuntimeEnvironment({
      VISITOR_ANALYTICS_WEBSITE_ID: websiteId,
    });

    // assert
    expect(environment.VISITOR_ANALYTICS_WEBSITE_ID).toBe(websiteId);
  });

  it.each([
    { setting: "empty", overrides: { VISITOR_ANALYTICS_WEBSITE_ID: "" } },
    { setting: "missing", overrides: {} },
  ])(
    "has no visitor analytics website id when the setting is $setting",
    ({ overrides }) => {
      // arrange, act
      const environment = loadTestRuntimeEnvironment(overrides);

      // assert
      expect(environment.VISITOR_ANALYTICS_WEBSITE_ID).toBeUndefined();
    },
  );

  it("refuses a visitor analytics website id that is not a UUID", () => {
    // arrange
    const load = () =>
      loadTestRuntimeEnvironment({
        VISITOR_ANALYTICS_WEBSITE_ID: "not-a-uuid",
      });

    // act, assert
    expect(load).toThrow("VISITOR_ANALYTICS_WEBSITE_ID");
  });

  it.each([
    "http://susanoo-ops.longhair-eagle.ts.net:3001",
    "https://dashboard.example",
  ])("loads %s as the visitor analytics dashboard origin", (origin) => {
    // arrange, act
    const environment = loadTestRuntimeEnvironment({
      VISITOR_ANALYTICS_DASHBOARD_ORIGIN: origin,
    });

    // assert
    expect(environment.VISITOR_ANALYTICS_DASHBOARD_ORIGIN).toBe(origin);
  });

  it.each([
    {
      setting: "empty",
      overrides: { VISITOR_ANALYTICS_DASHBOARD_ORIGIN: "" },
    },
    { setting: "missing", overrides: {} },
  ])(
    "has no visitor analytics dashboard origin when the setting is $setting",
    ({ overrides }) => {
      // arrange, act
      const environment = loadTestRuntimeEnvironment(overrides);

      // assert
      expect(environment.VISITOR_ANALYTICS_DASHBOARD_ORIGIN).toBeUndefined();
    },
  );

  it.each([
    "http://host:3001/path",
    "http://host:3001/",
    "http://host:99999",
    "http://host; script-src *",
    "ftp://host",
    "not a url",
  ])("refuses %s as the visitor analytics dashboard origin", (origin) => {
    // arrange
    const load = () =>
      loadTestRuntimeEnvironment({
        VISITOR_ANALYTICS_DASHBOARD_ORIGIN: origin,
      });

    // act, assert
    expect(load).toThrow(
      "VISITOR_ANALYTICS_DASHBOARD_ORIGIN must be an origin such as http://host:3001.",
    );
  });

  it("defaults the active waitlist offer to all coaching bundles", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment();

    // assert
    expect(environment.WAITLIST_ACTIVE_OFFER_PLAN).toBe("all-bundles");
    expect(environment.WAITLIST_ACTIVE_CAMPAIGN_SLUG).toBe(
      "all-bundles-launch-1",
    );
  });

  it("loads an explicit active waitlist offer", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment({
      WAITLIST_ACTIVE_OFFER_PLAN: "all-bundles",
      WAITLIST_ACTIVE_CAMPAIGN_SLUG: "all-bundles-launch-1",
    });

    // assert
    expect(environment.WAITLIST_ACTIVE_OFFER_PLAN).toBe("all-bundles");
    expect(environment.WAITLIST_ACTIVE_CAMPAIGN_SLUG).toBe(
      "all-bundles-launch-1",
    );
  });

  it("rejects retired annual waitlist offers", () => {
    // arrange
    // act
    const loadRetiredAnnualOffer = () =>
      loadTestRuntimeEnvironment({
        WAITLIST_ACTIVE_OFFER_PLAN: "12-months",
        WAITLIST_ACTIVE_CAMPAIGN_SLUG: "12-months-launch-1",
      });

    // assert
    expect(loadRetiredAnnualOffer).toThrow();
  });

  it("defaults Turnstile to Cloudflare local testing keys", () => {
    const environment = loadTestRuntimeEnvironment();

    expect(environment.TURNSTILE_SITE_KEY).toBe("1x00000000000000000000BB");
    expect(environment.TURNSTILE_SECRET_KEY).toBe(
      "1x0000000000000000000000000000000AA",
    );
    expect(environment.TURNSTILE_SITEVERIFY_URL).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    );
    expect(environment.TURNSTILE_STATIC_TOKEN).toBe("XXXX.DUMMY.TOKEN.XXXX");
  });

  it("rejects production runtime config that still uses Turnstile test keys", () => {
    expect(() =>
      loadRuntimeEnvironment(
        buildEnvironment({
          CLERK_WEBHOOK_SIGNING_SECRET: TEST_CLERK_WEBHOOK_SIGNING_SECRET,
          ENVIRONMENT: "production",
          NODE_ENV: "production",
          STORE_ASSET_ROOT: "/srv/store-assets",
          CLIENT_RESOURCE_ROOT: "/srv/client-resources",
          EXERCISE_VIDEO_ROOT: "/srv/exercise-videos",
          RECIPE_PHOTO_ROOT: "/srv/recipe-photos",
        }),
      ),
    ).toThrow(
      "Production Turnstile configuration requires real Cloudflare keys.",
    );
  });

  it("defaults product email delivery to the in-memory sender", () => {
    const environment = loadTestRuntimeEnvironment();

    expect(environment.PRODUCT_EMAIL_PROVIDER).toBe("memory");
  });

  it("loads deployed Resend config using current contact sender routing", () => {
    const environment = loadTestRuntimeEnvironment({
      BOT_DETECTION_PROVIDER: "turnstile",
      NODE_ENV: "production",
      ...STRIPE_TEST_ENVIRONMENT,
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      PRODUCT_EMAIL_FROM_ADDRESS: "contact@evoa.fit",
      PRODUCT_EMAIL_FROM_NAME: "Eli",
      PRODUCT_EMAIL_PROVIDER: "resend",
      PRODUCT_EMAIL_REPLY_TO: "contact@evoa.fit",
      PUBLIC_APP_URL: "https://evoa.fit",
      RESEND_API_KEY: "re_123",
      TURNSTILE_SECRET_KEY: "real-secret",
      TURNSTILE_SITE_KEY: "real-site-key",
    });

    expect(environment.PRODUCT_EMAIL_PROVIDER).toBe("resend");
    expect(environment.PRODUCT_EMAIL_FROM_ADDRESS).toBe("contact@evoa.fit");
    expect(environment.PRODUCT_EMAIL_REPLY_TO).toBe("contact@evoa.fit");
  });

  it("rejects deployed Resend config with a placeholder API key", () => {
    expect(() =>
      loadTestRuntimeEnvironment({
        NODE_ENV: "production",
        PRODUCT_EMAIL_FROM_ADDRESS: "contact@evoa.fit",
        PRODUCT_EMAIL_FROM_NAME: "Eli",
        PRODUCT_EMAIL_PROVIDER: "resend",
        PRODUCT_EMAIL_REPLY_TO: "contact@evoa.fit",
        PUBLIC_APP_URL: "https://evoa.fit",
        RESEND_API_KEY: "replace-me",
        TURNSTILE_SECRET_KEY: "real-secret",
        TURNSTILE_SITE_KEY: "real-site-key",
      }),
    ).toThrow(
      "Resend product email delivery requires a non-placeholder RESEND_API_KEY.",
    );
  });

  it("rejects Resend delivery without an API key", () => {
    expect(() =>
      loadTestRuntimeEnvironment({
        PRODUCT_EMAIL_PROVIDER: "resend",
        RESEND_API_KEY: undefined,
      }),
    ).toThrow("Resend product email delivery requires RESEND_API_KEY.");
  });

  it("defaults the assessment call coach email to a placeholder that names no real address", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment();

    // assert
    expect(environment.ASSESSMENT_CALL_COACH_EMAIL).toBe(
      "4e1c7a93b5d2@example.invalid",
    );
  });

  it("loads an explicit assessment call coach address", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment({
      ASSESSMENT_CALL_COACH_EMAIL: "coach@evoa.fit",
    });

    // assert
    expect(environment.ASSESSMENT_CALL_COACH_EMAIL).toBe("coach@evoa.fit");
  });

  it("requires a configured private Store asset root", () => {
    // arrange
    // act
    const loadWithoutAssetRoot = () =>
      loadTestRuntimeEnvironment({
        STORE_ASSET_ROOT: undefined,
      });

    // assert
    expect(loadWithoutAssetRoot).toThrow();
  });

  it("rejects a placeholder Store asset root in production", () => {
    // arrange
    // act
    const loadPlaceholderAssetRoot = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "production",
        STORE_ASSET_ROOT: "replace-me",
        TURNSTILE_SECRET_KEY: "real-secret",
        TURNSTILE_SITE_KEY: "real-site-key",
      });

    // assert
    expect(loadPlaceholderAssetRoot).toThrow(
      "Production Store assets require a non-placeholder STORE_ASSET_ROOT.",
    );
  });

  it("requires a configured private client resource root", () => {
    // arrange
    // act
    const loadWithoutResourceRoot = () =>
      loadTestRuntimeEnvironment({
        CLIENT_RESOURCE_ROOT: undefined,
      });

    // assert
    expect(loadWithoutResourceRoot).toThrow();
  });

  it("rejects a placeholder client resource root in production", () => {
    // arrange
    // act
    const loadPlaceholderResourceRoot = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "production",
        CLIENT_RESOURCE_ROOT: "replace-me",
        TURNSTILE_SECRET_KEY: "real-secret",
        TURNSTILE_SITE_KEY: "real-site-key",
      });

    // assert
    expect(loadPlaceholderResourceRoot).toThrow(
      "Production client resources require a non-placeholder CLIENT_RESOURCE_ROOT.",
    );
  });

  it("exposes the configured client resource root", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment({
      CLIENT_RESOURCE_ROOT: "/srv/client-resources",
    });

    // assert
    expect(environment.CLIENT_RESOURCE_ROOT).toBe("/srv/client-resources");
  });

  it("requires an exercise video root", () => {
    // arrange
    // act
    const loadWithoutVideoRoot = () =>
      loadTestRuntimeEnvironment({
        EXERCISE_VIDEO_ROOT: undefined,
      });

    // assert
    expect(loadWithoutVideoRoot).toThrow();
  });

  it("rejects a placeholder exercise video root in production", () => {
    // arrange
    // act
    const loadPlaceholderVideoRoot = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "production",
        EXERCISE_VIDEO_ROOT: "replace-me",
        TURNSTILE_SECRET_KEY: "real-secret",
        TURNSTILE_SITE_KEY: "real-site-key",
      });

    // assert
    expect(loadPlaceholderVideoRoot).toThrow(
      "Production exercise videos require a non-placeholder EXERCISE_VIDEO_ROOT.",
    );
  });

  it("exposes the configured exercise video root", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment({
      EXERCISE_VIDEO_ROOT: "/srv/exercise-videos",
    });

    // assert
    expect(environment.EXERCISE_VIDEO_ROOT).toBe("/srv/exercise-videos");
  });

  it("requires a recipe photo root", () => {
    // arrange
    // act
    const loadWithoutPhotoRoot = () =>
      loadTestRuntimeEnvironment({
        RECIPE_PHOTO_ROOT: undefined,
      });

    // assert
    expect(loadWithoutPhotoRoot).toThrow();
  });

  it("rejects a placeholder recipe photo root in production", () => {
    // arrange
    // act
    const loadPlaceholderPhotoRoot = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "production",
        RECIPE_PHOTO_ROOT: "replace-me",
        TURNSTILE_SECRET_KEY: "real-secret",
        TURNSTILE_SITE_KEY: "real-site-key",
      });

    // assert
    expect(loadPlaceholderPhotoRoot).toThrow(
      "Production recipe photos require a non-placeholder RECIPE_PHOTO_ROOT.",
    );
  });

  it("exposes the configured recipe photo root", () => {
    // arrange
    // act
    const environment = loadTestRuntimeEnvironment({
      RECIPE_PHOTO_ROOT: "/srv/recipe-photos",
    });

    // assert
    expect(environment.RECIPE_PHOTO_ROOT).toBe("/srv/recipe-photos");
  });

  it("starts without any Store management credential outside LOCAL", () => {
    // arrange
    // act
    const loadOutsideLocal = () =>
      loadTestRuntimeEnvironment({ ENVIRONMENT: "test" });

    // assert
    expect(loadOutsideLocal).not.toThrow();
  });

  it("rejects every Cloudflare Turnstile test-key family in deployed environments", () => {
    // arrange
    const loadWithTestSiteKey = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "test",
        NODE_ENV: "production",
        TURNSTILE_SECRET_KEY: "real-secret-key",
        TURNSTILE_SITE_KEY: "2x00000000000000000000AB",
      });
    const loadWithTestSecretKey = () =>
      loadTestRuntimeEnvironment({
        ENVIRONMENT: "test",
        NODE_ENV: "production",
        TURNSTILE_SECRET_KEY: "3x0000000000000000000000000000000AA",
        TURNSTILE_SITE_KEY: "real-site-key",
      });

    // act
    const loadDeployedEnvironmentWithTestKeys = [
      loadWithTestSiteKey,
      loadWithTestSecretKey,
    ];

    // assert
    for (const loadEnvironment of loadDeployedEnvironmentWithTestKeys) {
      expect(loadEnvironment).toThrow(
        "Production Turnstile configuration requires real Cloudflare keys.",
      );
    }
  });

  it("requires PUBLIC_APP_URL when Resend delivery is enabled", () => {
    // arrange
    // act
    const loadWithoutPublicUrl = () =>
      loadTestRuntimeEnvironment({
        PRODUCT_EMAIL_PROVIDER: "resend",
        PUBLIC_APP_URL: undefined,
        RESEND_API_KEY: "re_123",
      });

    // assert
    expect(loadWithoutPublicUrl).toThrow("PUBLIC_APP_URL");
  });

  it("rejects Resend delivery with invalid sender routing addresses", () => {
    expect(() =>
      loadTestRuntimeEnvironment({
        PRODUCT_EMAIL_FROM_ADDRESS: "replace-me",
        PRODUCT_EMAIL_PROVIDER: "resend",
        PRODUCT_EMAIL_REPLY_TO: "contact@evoa.fit",
        RESEND_API_KEY: "re_123",
      }),
    ).toThrow();
  });

  it("loads the expected TEST deployment configuration", () => {
    // arrange
    const testDeploymentConfiguration = {
      BOT_DETECTION_PROVIDER: "turnstile",
      NODE_ENV: "production",
      ...STRIPE_TEST_ENVIRONMENT,
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      PRODUCT_EMAIL_FROM_ADDRESS: "hello@test.evoa.fit",
      PRODUCT_EMAIL_FROM_NAME: "Evoa",
      PRODUCT_EMAIL_PROVIDER: "resend",
      PRODUCT_EMAIL_REPLY_TO: "support@test.evoa.fit",
      PUBLIC_APP_URL: "https://test.evoa.fit",
      RESEND_API_KEY: "re_123",
      TURNSTILE_SECRET_KEY: "real-secret",
      TURNSTILE_SITE_KEY: "real-site-key",
    } as const;

    // act
    const environment = loadTestRuntimeEnvironment({
      ...testDeploymentConfiguration,
    });

    // assert
    expect(environment.PRODUCT_EMAIL_PROVIDER).toBe("resend");
    expect(environment.PUBLIC_APP_URL).toBe("https://test.evoa.fit");
    expect(environment.RESEND_API_KEY).toBe("re_123");
    expect(environment.PRODUCT_EMAIL_FROM_ADDRESS).toBe("hello@test.evoa.fit");
    expect(environment.PRODUCT_EMAIL_REPLY_TO).toBe("support@test.evoa.fit");
    expect(environment.TURNSTILE_SITE_KEY).toBe("real-site-key");
    expect(environment.TURNSTILE_SECRET_KEY).toBe("real-secret");
    expect(environment.PAYMENTS_PROVIDER).toBe("stripe");
    expect(environment.CLIENT_MEDIA_PROVIDER).toBe("filesystem");
  });
});

describe("provider settings", () => {
  it("defaults to the static bot verifier and the in-memory email sender outside production", () => {
    // arrange
    const source = buildEnvironment({ ENVIRONMENT: "local" });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.BOT_DETECTION_PROVIDER).toBe("static");
    expect(environment.PRODUCT_EMAIL_PROVIDER).toBe("memory");
    expect(environment.PAYMENTS_PROVIDER).toBe("memory");
    expect(environment.CLIENT_MEDIA_PROVIDER).toBe("memory");
  });

  it.each([
    ["BOT_DETECTION_PROVIDER", "static"],
    ["PRODUCT_EMAIL_PROVIDER", "memory"],
    ["PAYMENTS_PROVIDER", "memory"],
    ["CLIENT_MEDIA_PROVIDER", "memory"],
    ["IDENTITY_PROVIDER", "memory"],
    ["FEATURE_FLAG_OVERRIDES", "browser"],
  ])("refuses %s=%s in a production runtime", (name, value) => {
    // arrange
    const source = buildEnvironment({
      ENVIRONMENT: "production",
      NODE_ENV: "production",
      [name]: value,
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(name);
  });

  it("requires PUBLIC_APP_URL", () => {
    // arrange
    const source = buildEnvironment({ PUBLIC_APP_URL: undefined });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow("PUBLIC_APP_URL");
  });
});

describe("payments settings", () => {
  it("loads the Stripe provider with its secrets and an API base URL override", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      STRIPE_API_BASE_URL: "http://127.0.0.1:8089",
    });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.PAYMENTS_PROVIDER).toBe("stripe");
    expect(environment.STRIPE_SECRET_KEY).toBe("sk_test_payments");
    expect(environment.STRIPE_WEBHOOK_SIGNING_SECRET).toBe("whsec_payments");
    expect(environment.STRIPE_API_BASE_URL).toBe("http://127.0.0.1:8089");
  });

  it.each(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SIGNING_SECRET"])(
    "refuses the Stripe provider without %s",
    (name) => {
      // arrange
      const source = buildEnvironment({
        ...STRIPE_TEST_ENVIRONMENT,
        [name]: undefined,
      });

      // act
      const load = () => loadRuntimeEnvironment(source);

      // assert
      expect(load).toThrow(`Stripe payments require ${name}.`);
    },
  );

  it.each(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SIGNING_SECRET"])(
    "refuses the Stripe provider with a placeholder %s",
    (name) => {
      // arrange
      const source = buildEnvironment({
        ...STRIPE_TEST_ENVIRONMENT,
        [name]: "replace-me",
      });

      // act
      const load = () => loadRuntimeEnvironment(source);

      // assert
      expect(load).toThrow(
        `Stripe payments require a non-placeholder ${name}.`,
      );
    },
  );

  it("refuses a Stripe API base URL that is not http or https", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      STRIPE_API_BASE_URL: "ftp://127.0.0.1:8089",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow("STRIPE_API_BASE_URL");
  });

  it("refuses a Stripe API base URL override in a production runtime", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      NODE_ENV: "production",
      STRIPE_API_BASE_URL: "https://127.0.0.1:8089",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "STRIPE_API_BASE_URL is a test override and is refused in a production runtime.",
    );
  });

  it("loads the pinned customer-portal configuration", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      STRIPE_PORTAL_CONFIGURATION_ID: "bpc_payments",
    });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.STRIPE_PORTAL_CONFIGURATION_ID).toBe("bpc_payments");
  });

  it("refuses a customer-portal configuration that is not a Stripe portal configuration id", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      STRIPE_PORTAL_CONFIGURATION_ID: "replace-me",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "STRIPE_PORTAL_CONFIGURATION_ID must be a Stripe customer-portal configuration id.",
    );
  });

  it("requires the customer-portal configuration for the Stripe provider in production", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      ENVIRONMENT: "production",
      NODE_ENV: "production",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "Production requires STRIPE_PORTAL_CONFIGURATION_ID for the Stripe customer portal.",
    );
  });

  it.each(["on", "off"])(
    "starts production with payments disabled and coming-soon mode %s without Stripe credentials",
    (mode) => {
      const environment = loadRuntimeEnvironment(
        buildEnvironment({
          ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
          ENVIRONMENT: "production",
          NODE_ENV: "production",
          COMING_SOON_MODE: mode,
          PAYMENTS_PROVIDER: "disabled",
          CLERK_WEBHOOK_SIGNING_SECRET: TEST_CLERK_WEBHOOK_SIGNING_SECRET,
          BOT_DETECTION_PROVIDER: "turnstile",
          TURNSTILE_SECRET_KEY: "turnstile-secret",
          TURNSTILE_SITE_KEY: "turnstile-site",
          PRODUCT_EMAIL_PROVIDER: "resend",
          PRODUCT_EMAIL_FROM_ADDRESS: "contact@evoa.fit",
          PRODUCT_EMAIL_FROM_NAME: "Evoa",
          PRODUCT_EMAIL_REPLY_TO: "contact@evoa.fit",
          RESEND_API_KEY: "re_123",
        }),
      );
      expect(environment.PAYMENTS_PROVIDER).toBe("disabled");
    },
  );

  it("leaves the customer-portal configuration optional in a TEST production runtime", () => {
    // arrange
    const source = buildEnvironment({
      ...STRIPE_TEST_ENVIRONMENT,
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      BOT_DETECTION_PROVIDER: "turnstile",
      NODE_ENV: "production",
      PRODUCT_EMAIL_FROM_ADDRESS: "contact@evoa.fit",
      PRODUCT_EMAIL_FROM_NAME: "Eli",
      PRODUCT_EMAIL_PROVIDER: "resend",
      PRODUCT_EMAIL_REPLY_TO: "contact@evoa.fit",
      RESEND_API_KEY: "re_123",
      TURNSTILE_SECRET_KEY: "real-secret",
      TURNSTILE_SITE_KEY: "real-site-key",
    });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.STRIPE_PORTAL_CONFIGURATION_ID).toBeUndefined();
  });

  it("accepts the memory provider without Stripe secrets outside production", () => {
    // arrange
    const source = buildEnvironment({ PAYMENTS_PROVIDER: "memory" });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.PAYMENTS_PROVIDER).toBe("memory");
    expect(environment.STRIPE_SECRET_KEY).toBeUndefined();
  });
});

describe("client files settings", () => {
  const committedDevelopmentKey = readCommittedExampleValue("CLIENT_MEDIA_KEY");

  it("loads the filesystem provider with its root, key and key id", () => {
    // arrange
    const source = buildEnvironment(FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT);

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.CLIENT_MEDIA_PROVIDER).toBe("filesystem");
    expect(environment.CLIENT_MEDIA_ROOT).toBe("/srv/client-media");
    expect(environment.CLIENT_MEDIA_KEY).toBe(
      FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT.CLIENT_MEDIA_KEY,
    );
    expect(environment.CLIENT_MEDIA_KEY_ID).toBe("test-1");
  });

  it.each(["CLIENT_MEDIA_ROOT", "CLIENT_MEDIA_KEY", "CLIENT_MEDIA_KEY_ID"])(
    "refuses the filesystem provider without %s",
    (name) => {
      // arrange
      const source = buildEnvironment({
        ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
        [name]: undefined,
      });

      // act
      const load = () => loadRuntimeEnvironment(source);

      // assert
      expect(load).toThrow(`Filesystem client media requires ${name}.`);
    },
  );

  it.each([
    ["a placeholder", "replace-me"],
    ["a 16-byte key", "q83vEjRWeJCrze8SNFZ4kA=="],
    ["a 33-byte key", "q83vEjRWeJCrze8SNFZ4kKvN7xI0VniQq83vEjRWeJCr"],
    [
      "a key with characters outside base64",
      "q83vEjRWeJCrze8SNFZ4kKvN7xI0VniQq83vEjRWeJ!=",
    ],
  ])("refuses %s as CLIENT_MEDIA_KEY", (_description, key) => {
    // arrange
    const source = buildEnvironment({
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      CLIENT_MEDIA_KEY: key,
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "CLIENT_MEDIA_KEY must be the base64 encoding of 32 bytes.",
    );
  });

  it("accepts the committed development key outside production", () => {
    // arrange
    const source = buildEnvironment({
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      CLIENT_MEDIA_KEY: committedDevelopmentKey,
      ENVIRONMENT: "local",
    });

    // act
    const environment = loadRuntimeEnvironment(source);

    // assert
    expect(environment.CLIENT_MEDIA_KEY).toBe(committedDevelopmentKey);
  });

  it("refuses the committed development key in a production runtime", () => {
    // arrange
    const source = buildEnvironment({
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      CLIENT_MEDIA_KEY: committedDevelopmentKey,
      NODE_ENV: "production",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "Production client media requires a CLIENT_MEDIA_KEY other than the committed development key.",
    );
  });

  it("refuses a placeholder key in a production runtime", () => {
    // arrange
    const source = buildEnvironment({
      ...FILESYSTEM_CLIENT_MEDIA_ENVIRONMENT,
      CLIENT_MEDIA_KEY: "replace-me",
      NODE_ENV: "production",
    });

    // act
    const load = () => loadRuntimeEnvironment(source);

    // assert
    expect(load).toThrow(
      "CLIENT_MEDIA_KEY must be the base64 encoding of 32 bytes.",
    );
  });
});

function readCommittedExampleValue(name: string): string {
  const example = readFileSync(
    resolve(import.meta.dirname, "../../../../.env.example"),
    "utf8",
  );
  const line = example
    .split("\n")
    .find((candidate) => candidate.startsWith(`${name}=`));

  if (!line) {
    throw new Error(`.env.example does not define ${name}.`);
  }

  return line.slice(name.length + 1);
}

describe("feature flag overrides mode", () => {
  it.each(["local", "test"])(
    "lets browsers override feature flags in %s by default",
    (environment) => {
      // arrange
      const source = buildEnvironment({ ENVIRONMENT: environment });

      // act
      const mode = resolveFeatureFlagOverridesMode(
        loadRuntimeEnvironment(source),
      );

      // assert
      expect(mode).toBe("browser");
    },
  );

  it("turns feature flag overrides off outside local and test by default", () => {
    // arrange
    const source = buildEnvironment({ ENVIRONMENT: "preview" });

    // act
    const mode = resolveFeatureFlagOverridesMode(
      loadRuntimeEnvironment(source),
    );

    // assert
    expect(mode).toBe("none");
  });
});

describe("buildRedirectPath", () => {
  it("prefixes the app base path onto the redirect target", () => {
    // arrange
    const basePath = "/eli-coach-platform";
    const targetPath = "/sign-in-failed";

    // act
    const redirectPath = buildRedirectPath(basePath, targetPath);

    // assert
    expect(redirectPath).toBe("/eli-coach-platform/sign-in-failed");
  });

  it("builds an unprefixed redirect target when the app is served at the root", () => {
    // arrange
    const basePath = "/";
    const targetPath = "/store";

    // act
    const redirectPath = buildRedirectPath(basePath, targetPath);

    // assert
    expect(redirectPath).toBe("/store");
  });

  it("keeps a single slash between a trailing-slash base path and its target", () => {
    // arrange
    const basePath = "/eli-coach-platform/";
    const targetPath = "/store";

    // act
    const redirectPath = buildRedirectPath(basePath, targetPath);

    // assert
    expect(redirectPath).toBe("/eli-coach-platform/store");
  });

  it("adds the leading slash a bare target path is missing", () => {
    // arrange
    const basePath = "/eli-coach-platform";
    const targetPath = "store";

    // act
    const redirectPath = buildRedirectPath(basePath, targetPath);

    // assert
    expect(redirectPath).toBe("/eli-coach-platform/store");
  });
});

describe("database connection helpers", () => {
  const loadTestRuntimeEnvironment = (
    overrides: Parameters<typeof loadRuntimeEnvironment>[0] = {},
  ) => loadRuntimeEnvironment(buildEnvironment(overrides));

  it("builds a postgres connection string from connection pieces", () => {
    expect(
      buildPostgresConnectionString({
        credentials: {
          name: "app-user",
          password: "app-password",
        },
        database: "eli_coach_platform",
        host: "127.0.0.1",
        port: 55437,
      }),
    ).toBe(
      "postgresql://app-user:app-password@127.0.0.1:55437/eli_coach_platform",
    );
  });

  it("resolves runtime database connection pieces directly from runtime env", () => {
    expect(
      resolveRuntimeDatabaseConnection(loadTestRuntimeEnvironment()),
    ).toEqual({
      credentials: {
        name: "app-user",
        password: "app-password",
      },
      database: "eli_coach_platform",
      host: "127.0.0.1",
      port: 55437,
    });
  });

  it("requires explicit runtime database connection pieces", () => {
    expect(() =>
      resolveRuntimeDatabaseConnection(
        loadTestRuntimeEnvironment({
          DATABASE_HOST: undefined,
          DATABASE_NAME: undefined,
          DATABASE_PASSWORD: undefined,
          DATABASE_PORT: undefined,
          DATABASE_USER: undefined,
        }),
      ),
    ).toThrow(
      "Database connection pieces are required. Expected DATABASE_HOST, DATABASE_PORT, DATABASE_NAME, DATABASE_USER, and DATABASE_PASSWORD.",
    );
  });
});

describe("Clerk runtime environment", () => {
  const validClerkEnvironment = buildEnvironment();

  it("parses well-formed Clerk configuration", () => {
    // arrange
    // act
    const environment: RuntimeEnvironment = loadRuntimeEnvironment(
      validClerkEnvironment,
    );

    // assert
    expect(environment.CLERK_PUBLISHABLE_KEY).toBe(
      CLERK_TEST_ENVIRONMENT.CLERK_PUBLISHABLE_KEY,
    );
    expect(environment.CLERK_SECRET_KEY).toBe(
      CLERK_TEST_ENVIRONMENT.CLERK_SECRET_KEY,
    );
    expect(environment.CLERK_SIGN_IN_URL).toBe(
      CLERK_TEST_ENVIRONMENT.CLERK_SIGN_IN_URL,
    );
    expect(environment.CLERK_SIGN_UP_URL).toBe(
      CLERK_TEST_ENVIRONMENT.CLERK_SIGN_UP_URL,
    );
    expect(environment.CLERK_API_URL).toBeUndefined();
    expect(environment.IDENTITY_PROVIDER).toBe("clerk");
    expect(environment.CLERK_WEBHOOK_SIGNING_SECRET).toBeUndefined();
    expect(environment.BOOTSTRAP_COACH_AUTH_SUBJECT_ID).toBeUndefined();
  });

  it("rejects a placeholder publishable key", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      CLERK_PUBLISHABLE_KEY: "replace-me",
    };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(/CLERK_PUBLISHABLE_KEY/);
  });

  it("rejects a missing secret key", () => {
    // arrange
    const source = { ...validClerkEnvironment, CLERK_SECRET_KEY: undefined };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(/CLERK_SECRET_KEY/);
  });

  it("requires CLERK_SIGN_IN_URL to be a URL", () => {
    // arrange
    const source = { ...validClerkEnvironment, CLERK_SIGN_IN_URL: "not-a-url" };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(/CLERK_SIGN_IN_URL/);
  });

  it.each([
    ["missing", undefined],
    ["not a URL", "not-a-url"],
  ])("requires CLERK_SIGN_UP_URL, refusing one %s", (_label, value) => {
    // arrange
    const source = { ...validClerkEnvironment, CLERK_SIGN_UP_URL: value };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(/CLERK_SIGN_UP_URL/);
  });

  it("accepts the in-memory identity provider and a Backend API override outside production", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      CLERK_API_URL: "http://127.0.0.1:8089",
      IDENTITY_PROVIDER: "memory",
    };
    // act
    const environment = loadRuntimeEnvironment(source);
    // assert
    expect(environment.IDENTITY_PROVIDER).toBe("memory");
    expect(environment.CLERK_API_URL).toBe("http://127.0.0.1:8089");
  });

  it("rejects an unknown identity provider", () => {
    // arrange
    const source = { ...validClerkEnvironment, IDENTITY_PROVIDER: "auth0" };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(/IDENTITY_PROVIDER/);
  });

  it("refuses a Backend API override in a production runtime", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      CLERK_API_URL: "https://api.example.com",
      ENVIRONMENT: "production",
      NODE_ENV: "production",
    };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(
      "CLERK_API_URL is a test override and is refused in a production runtime.",
    );
  });

  it("accepts a well-formed webhook signing secret", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      CLERK_WEBHOOK_SIGNING_SECRET: "whsec_x",
    };
    // act
    const environment = loadRuntimeEnvironment(source);
    // assert
    expect(environment.CLERK_WEBHOOK_SIGNING_SECRET).toBe("whsec_x");
  });

  it.each([
    ["outside production", "test"],
    ["in production", "production"],
  ])(
    "rejects a malformed webhook signing secret %s",
    (_description, environmentName) => {
      // arrange
      const source = {
        ...validClerkEnvironment,
        CLERK_WEBHOOK_SIGNING_SECRET: "nonsense",
        ENVIRONMENT: environmentName,
      };
      // act
      const act = () => loadRuntimeEnvironment(source);
      // assert
      expect(act).toThrow(
        "CLERK_WEBHOOK_SIGNING_SECRET must be a Clerk signing secret.",
      );
    },
  );

  it("requires a webhook signing secret in production", () => {
    // arrange
    const source = { ...validClerkEnvironment, ENVIRONMENT: "production" };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(
      "Production requires CLERK_WEBHOOK_SIGNING_SECRET for Clerk webhook verification.",
    );
  });

  it("does not require a webhook signing secret outside production", () => {
    // arrange
    const source = { ...validClerkEnvironment, ENVIRONMENT: "test" };
    // act
    const environment = loadRuntimeEnvironment(source);
    // assert
    expect(environment.CLERK_WEBHOOK_SIGNING_SECRET).toBeUndefined();
  });

  it("accepts a well-formed bootstrap coach auth subject id", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      BOOTSTRAP_COACH_AUTH_SUBJECT_ID: "user_abc123",
    };
    // act
    const environment = loadRuntimeEnvironment(source);
    // assert
    expect(environment.BOOTSTRAP_COACH_AUTH_SUBJECT_ID).toBe("user_abc123");
  });

  it("rejects a placeholder bootstrap coach auth subject id", () => {
    // arrange
    const source = {
      ...validClerkEnvironment,
      BOOTSTRAP_COACH_AUTH_SUBJECT_ID: "replace-me",
    };
    // act
    const act = () => loadRuntimeEnvironment(source);
    // assert
    expect(act).toThrow(
      "BOOTSTRAP_COACH_AUTH_SUBJECT_ID must be a Clerk user id.",
    );
  });

  it("accepts an absent bootstrap coach auth subject id", () => {
    // arrange
    // act
    const environment = loadRuntimeEnvironment(validClerkEnvironment);
    // assert
    expect(environment.BOOTSTRAP_COACH_AUTH_SUBJECT_ID).toBeUndefined();
  });

  it("rejects a coming-soon mode that is neither on nor off", () => {
    // arrange
    const source = { ...validClerkEnvironment, COMING_SOON_MODE: "yes" };

    // act
    const act = () => loadRuntimeEnvironment(source);

    // assert
    expect(act).toThrow();
  });
});
