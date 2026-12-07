import type { APIRequestContext } from "@playwright/test";
import { describe, expect, it } from "vitest";

import {
  ClerkFrontendActivity,
  clerkCookiesWhole,
  ClerkCookieStillness,
  holdBrowserApiRequestsUntil,
  QUIET_AFTER_ANSWER_MS,
  STILL_FOR_MS,
} from "./clerk-cookie-writes";

const SIGNED_IN = [
  { name: "__clerk_db_jwt" },
  { name: "__clerk_db_jwt_0ocFdLKf" },
  { name: "__client_uat" },
  { name: "__client_uat_0ocFdLKf" },
  { name: "__session" },
  { name: "__session_0ocFdLKf" },
];

function without(name: string) {
  return SIGNED_IN.filter((cookie) => cookie.name !== name);
}

describe("clerkCookiesWhole", () => {
  it("holds for a signed-in session whose cookies are all written", () => {
    // arrange
    const cookies = SIGNED_IN;

    // act
    const whole = clerkCookiesWhole(cookies, { devBrowserSeen: true });

    // assert
    expect(whole).toBe(true);
  });

  it("holds for a visitor before Clerk has made a development browser", () => {
    // arrange
    const cookies = [{ name: "__eli_feature_flags" }];

    // act
    const whole = clerkCookiesWhole(cookies, { devBrowserSeen: false });

    // assert
    expect(whole).toBe(true);
  });

  it("holds on a page that wrote only the unsuffixed cookies", () => {
    // arrange
    const cookies = [
      { name: "__clerk_db_jwt" },
      { name: "__client_uat" },
      { name: "__session" },
    ];

    // act
    const whole = clerkCookiesWhole(cookies, { devBrowserSeen: true });

    // assert
    expect(whole).toBe(true);
  });

  it("does not hold while both development browser cookies are removed for rewriting", () => {
    // arrange
    const cookies = without("__clerk_db_jwt").filter(
      (cookie) => cookie.name !== "__clerk_db_jwt_0ocFdLKf",
    );

    // act
    const whole = clerkCookiesWhole(cookies, { devBrowserSeen: true });

    // assert
    expect(whole).toBe(false);
  });

  it.each([
    ["development browser", "__clerk_db_jwt"],
    ["client activity", "__client_uat"],
    ["session", "__session"],
  ])(
    "does not hold while the suffixed %s cookie is written but the plain one is not yet",
    (_label, plain) => {
      // arrange
      const cookies = without(plain);

      // act
      const whole = clerkCookiesWhole(cookies, { devBrowserSeen: true });

      // assert
      expect(whole).toBe(false);
    },
  );

  it("does not hold while a session has no client activity cookie", () => {
    // arrange
    const cookies = [
      { name: "__clerk_db_jwt" },
      { name: "__clerk_db_jwt_0ocFdLKf" },
      { name: "__session" },
      { name: "__session_0ocFdLKf" },
    ];

    // act
    const whole = clerkCookiesWhole(cookies, { devBrowserSeen: true });

    // assert
    expect(whole).toBe(false);
  });
});

describe("ClerkFrontendActivity", () => {
  it("is quiet before Clerk has been answered by its Frontend API", () => {
    // arrange
    const activity = new ClerkFrontendActivity();

    // act
    const quiet = activity.isQuiet(0);

    // assert
    expect(quiet).toBe(true);
  });

  it("is quiet while no answer has come, however long a request has waited", () => {
    // arrange
    const activity = new ClerkFrontendActivity();

    // act
    const quiet = activity.isQuiet(10);

    // assert
    expect(quiet).toBe(true);
  });

  it("is not quiet right after an answer, while Clerk writes its cookies from it", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.answered("client", 1_000);

    // act
    const quiet = activity.isQuiet(1_000 + QUIET_AFTER_ANSWER_MS - 1);

    // assert
    expect(quiet).toBe(false);
  });

  it("is quiet once the latest answer is older than the quiet time", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.answered("client", 1_000);
    activity.answered("client", 1_200);

    // act
    const quiet = activity.isQuiet(1_200 + QUIET_AFTER_ANSWER_MS);

    // assert
    expect(quiet).toBe(true);
  });
});

describe("ClerkFrontendActivity idleness", () => {
  it("is not idle while a Frontend API request waits for its answer", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client");

    // act
    const idle = activity.isIdle(10_000);

    // assert
    expect(idle).toBe(false);
  });

  it("is not idle right after the last answer, while Clerk writes its cookies from it", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client");
    activity.answered("client", 1_000);

    // act
    const idle = activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS - 1);

    // assert
    expect(idle).toBe(false);
  });

  it("is idle once every request is answered and the quiet time has passed", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment");
    activity.asked("client");
    activity.answered("environment", 1_000);
    activity.answered("client", 1_100);

    // act
    const idle = activity.isIdle(1_100 + QUIET_AFTER_ANSWER_MS);

    // assert
    expect(idle).toBe(true);
  });

  it("still waits for the other request when one request is reported answered twice", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment");
    activity.asked("client");
    activity.answered("environment", 1_000);
    activity.answered("environment", 1_001);

    // act
    const idle = activity.isIdle(10_000);

    // assert
    expect(idle).toBe(false);
  });
});

describe("ClerkFrontendActivity across documents", () => {
  it("is idle once a new document replaces the one whose request was never answered", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client");

    // act
    activity.documentReplaced();

    // assert
    expect(activity.isIdle(10_000)).toBe(true);
  });

  it("waits for a request the new document asks", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("old client");
    activity.documentReplaced();

    // act
    activity.asked("new client");

    // assert
    expect(activity.isIdle(10_000)).toBe(false);
  });
});

describe("ClerkCookieStillness", () => {
  it("is not still on the first look at the cookies", () => {
    // arrange
    const stillness = new ClerkCookieStillness();

    // act
    stillness.observe([{ name: "__session" }], 1_000);

    // assert
    expect(stillness.isStill(1_000)).toBe(false);
  });

  it("is still once the same cookies have been there for the still time", () => {
    // arrange
    const stillness = new ClerkCookieStillness();
    stillness.observe([{ name: "__session" }, { name: "__client_uat" }], 1_000);

    // act
    stillness.observe(
      [{ name: "__client_uat" }, { name: "__session" }],
      1_000 + STILL_FOR_MS,
    );

    // assert
    expect(stillness.isStill(1_000 + STILL_FOR_MS)).toBe(true);
  });

  it("starts again when a cookie appears or goes", () => {
    // arrange
    const stillness = new ClerkCookieStillness();
    stillness.observe([{ name: "__session" }], 1_000);
    stillness.observe([{ name: "__session" }], 1_000 + STILL_FOR_MS);

    // act
    stillness.observe([], 2_000 + STILL_FOR_MS);

    // assert
    expect(stillness.isStill(2_000 + STILL_FOR_MS)).toBe(false);
  });
});

const API_REQUEST_METHODS = [
  "fetch",
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
] as const;

function recordingRequestContext() {
  const sent: { method: string; args: unknown[] }[] = [];
  const context = Object.fromEntries(
    API_REQUEST_METHODS.map((method) => [
      method,
      async (...args: unknown[]) => {
        sent.push({ method, args });
        return `answer to ${method}`;
      },
    ]),
  );

  return { request: context as unknown as APIRequestContext, sent };
}

function settlement() {
  let settle = () => {};
  const settled = new Promise<void>((resolve) => {
    settle = resolve;
  });

  return { settle, untilSettled: () => settled };
}

describe("holdBrowserApiRequestsUntil", () => {
  it.each(API_REQUEST_METHODS)(
    "holds a %s request sent with the browser's cookies until Clerk's cookies settle",
    async (method) => {
      // arrange
      const { request, sent } = recordingRequestContext();
      const { settle, untilSettled } = settlement();
      holdBrowserApiRequestsUntil(request, untilSettled);

      // act
      const answer = request[method]("/api/coach/exercises", { data: {} });
      await Promise.resolve();
      const sentBeforeSettling = sent.length;
      settle();

      // assert
      expect(sentBeforeSettling).toBe(0);
      await expect(answer).resolves.toBe(`answer to ${method}`);
      expect(sent).toEqual([
        { method, args: ["/api/coach/exercises", { data: {} }] },
      ]);
    },
  );
});
