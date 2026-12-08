import { EventEmitter } from "node:events";
import { performance } from "node:perf_hooks";

import type { APIRequestContext, Page } from "@playwright/test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ANSWER_DUE_WITHIN_MS,
  ClerkCookieProbe,
  ClerkFrontendActivity,
  clerkCookiesWhole,
  ClerkCookieStillness,
  holdBrowserApiRequestsUntil,
  QUIET_AFTER_ANSWER_MS,
  STILL_FOR_MS,
  trackClerkFrontendActivity,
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
    activity.asked("client", 0);

    // act
    const idle = activity.isIdle(10_000);

    // assert
    expect(idle).toBe(false);
  });

  it("is not idle right after the last answer, while Clerk writes its cookies from it", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 0);
    activity.answered("client", 1_000);

    // act
    const idle = activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS - 1);

    // assert
    expect(idle).toBe(false);
  });

  it("is idle once every request is answered and the quiet time has passed", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment", 0);
    activity.asked("client", 0);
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
    activity.asked("environment", 0);
    activity.asked("client", 0);
    activity.answered("environment", 1_000);
    activity.answered("environment", 1_001);

    // act
    const idle = activity.isIdle(10_000);

    // assert
    expect(idle).toBe(false);
  });
});

describe("ClerkFrontendActivity for a request the app sends", () => {
  it("has an answer due for a request that was awaiting its answer when the app request was sent", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment", 1_000);
    const awaitedWhenSent = activity.awaitedNow();

    // act
    const noAnswerDue = activity.hasNoAnswerDue(awaitedWhenSent, 1_010);

    // assert
    expect(noAnswerDue).toBe(false);
  });

  it("has no answer due once every request awaited when the app request was sent has its answer", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment", 900);
    activity.asked("client", 900);
    const awaitedWhenSent = activity.awaitedNow();
    activity.answered("client", 1_000);

    // act
    activity.answered("environment", 1_100);

    // assert
    expect(activity.hasNoAnswerDue(awaitedWhenSent, 1_100)).toBe(true);
  });

  it("does not wait for a request Clerk asks after the app request was sent", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    const awaitedWhenSent = activity.awaitedNow();

    // act
    activity.asked("token refresh", 1_000);

    // assert
    expect(activity.hasNoAnswerDue(awaitedWhenSent, 1_000)).toBe(true);
  });

  it("has no answer due once a new document replaces the one whose request was never answered", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 1_000);
    const awaitedWhenSent = activity.awaitedNow();

    // act
    activity.documentReplaced();

    // assert
    expect(activity.hasNoAnswerDue(awaitedWhenSent, 1_010)).toBe(true);
  });

  it("still has the last answer of requests Clerk sent together due when an earlier answer's quiet time ends", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("environment", 330);
    activity.asked("client", 330);
    activity.asked("environment again", 391);
    activity.asked("client again", 391);
    const awaitedWhenSent = activity.awaitedNow();
    activity.answered("client", 526);
    activity.answered("environment", 539);
    activity.answered("client again", 591);

    // act
    const noAnswerDue = activity.hasNoAnswerDue(
      awaitedWhenSent,
      591 + QUIET_AFTER_ANSWER_MS,
    );

    // assert
    expect(noAnswerDue).toBe(false);
  });

  it("still has an answer due just before it is overdue", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 12_867);
    const awaitedWhenSent = activity.awaitedNow();

    // act
    const noAnswerDue = activity.hasNoAnswerDue(
      awaitedWhenSent,
      12_867 + ANSWER_DUE_WITHIN_MS - 1,
    );

    // assert
    expect(noAnswerDue).toBe(false);
  });

  it("has no answer due once a request awaited when the app request was sent is overdue", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 12_867);
    const awaitedWhenSent = activity.awaitedNow();

    // act
    const noAnswerDue = activity.hasNoAnswerDue(
      awaitedWhenSent,
      12_867 + ANSWER_DUE_WITHIN_MS,
    );

    // assert
    expect(noAnswerDue).toBe(true);
  });

  it("is still not idle while an overdue request waits for its answer", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 12_867);

    // act
    const idle = activity.isIdle(12_867 + ANSWER_DUE_WITHIN_MS);

    // assert
    expect(idle).toBe(false);
  });
});

describe("ClerkFrontendActivity for a step on a hosted page", () => {
  it("has an answer due for a request asked less than the given time ago", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("send code", 1_000);

    // act
    const noAnswerDue = activity.hasNoAnswerDueWithin(4_000, 4_999);

    // assert
    expect(noAnswerDue).toBe(false);
  });

  it("has no answer due once every awaited request was asked at least the given time ago", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("send code", 1_000);
    activity.asked("client", 1_500);

    // act
    const noAnswerDue = activity.hasNoAnswerDueWithin(4_000, 5_500);

    // assert
    expect(noAnswerDue).toBe(true);
  });

  it("has no answer due for a request that has its answer", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("send code", 1_000);

    // act
    activity.answered("send code", 1_200);

    // assert
    expect(activity.hasNoAnswerDueWithin(4_000, 1_200)).toBe(true);
  });
});

describe("ClerkFrontendActivity across documents", () => {
  it("is idle once a new document replaces the one whose request was never answered", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("client", 0);

    // act
    activity.documentReplaced();

    // assert
    expect(activity.isIdle(10_000)).toBe(true);
  });

  it("waits for a request the new document asks", () => {
    // arrange
    const activity = new ClerkFrontendActivity();
    activity.asked("old client", 0);
    activity.documentReplaced();

    // act
    activity.asked("new client", 1_000);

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

const APP_URL = "http://localhost:5173";
const FRONTEND_API_HOST = "clerk.frontend-api.test";
const FRONTEND_API_URL = `https://${FRONTEND_API_HOST}/v1/client`;

function pageWithCookies(...cookieLists: { name: string }[][]) {
  const remaining = [...cookieLists];
  const page = {
    context: () => ({ cookies: async () => remaining.shift() ?? [] }),
  };

  return page as unknown as Page;
}

function readingClockAt(...instants: number[]) {
  const remaining = [...instants];
  vi.spyOn(performance, "now").mockImplementation(
    () => remaining.shift() ?? instants[instants.length - 1],
  );
}

describe("ClerkCookieProbe", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("answers whole for a signed-in session whose cookies are all written", async () => {
    // arrange
    readingClockAt(1_000);
    const probe = new ClerkCookieProbe(pageWithCookies(SIGNED_IN), APP_URL);

    // act
    const whole = await probe.areWhole();

    // assert
    expect(whole).toBe(true);
  });

  it("answers not whole while a suffixed cookie is written but its plain one is not yet", async () => {
    // arrange
    readingClockAt(1_000);
    const probe = new ClerkCookieProbe(
      pageWithCookies(without("__session")),
      APP_URL,
    );

    // act
    const whole = await probe.areWhole();

    // assert
    expect(whole).toBe(false);
  });

  it("answers not whole once the development browser cookies it has seen go missing", async () => {
    // arrange
    readingClockAt(1_000);
    const probe = new ClerkCookieProbe(
      pageWithCookies(SIGNED_IN, [
        { name: "__client_uat" },
        { name: "__session" },
      ]),
      APP_URL,
    );
    await probe.areWhole();

    // act
    const whole = await probe.areWhole();

    // assert
    expect(whole).toBe(false);
  });

  it("answers whole once broken cookies have stayed the same for the still time", async () => {
    // arrange
    readingClockAt(1_000, 1_000, 1_000 + STILL_FOR_MS);
    const broken = without("__session");
    const probe = new ClerkCookieProbe(
      pageWithCookies(broken, broken),
      APP_URL,
    );
    await probe.areWhole();

    // act
    const whole = await probe.areWhole();

    // assert
    expect(whole).toBe(true);
  });
});

type FakeRequest = {
  url: () => string;
  isNavigationRequest: () => boolean;
  frame: () => unknown;
};

const MAIN_FRAME = { name: "main" };
const CHILD_FRAME = { name: "child" };

function browserPage() {
  const events = new EventEmitter();
  const page = Object.assign(events, { mainFrame: () => MAIN_FRAME });

  return { page: page as unknown as Page, events };
}

function frontendApiRequest(url = FRONTEND_API_URL): FakeRequest {
  return {
    url: () => url,
    isNavigationRequest: () => false,
    frame: () => MAIN_FRAME,
  };
}

function documentRequest(frame: unknown): FakeRequest {
  return {
    url: () => `${APP_URL}/coach`,
    isNavigationRequest: () => true,
    frame: () => frame,
  };
}

function responseTo(request: FakeRequest, status: number) {
  return { request: () => request, status: () => status };
}

describe("trackClerkFrontendActivity", () => {
  beforeEach(() => {
    vi.stubEnv("CLERK_FAPI", FRONTEND_API_HOST);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("is not idle while a Frontend API request waits for its answer", () => {
    // arrange
    const { page, events } = browserPage();
    const activity = trackClerkFrontendActivity(page);

    // act
    events.emit("request", frontendApiRequest());

    // assert
    expect(activity.isIdle(10_000)).toBe(false);
  });

  it.each(["requestfinished", "requestfailed"])(
    "is idle only the quiet time after a Frontend API request reports %s",
    (event) => {
      // arrange
      readingClockAt(1_000);
      const { page, events } = browserPage();
      const activity = trackClerkFrontendActivity(page);
      const request = frontendApiRequest();
      events.emit("request", request);

      // act
      events.emit(event, request);

      // assert
      expect(activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS - 1)).toBe(false);
      expect(activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS)).toBe(true);
    },
  );

  it("is idle only the quiet time after a Frontend API request gets its response", () => {
    // arrange
    readingClockAt(1_000);
    const { page, events } = browserPage();
    const activity = trackClerkFrontendActivity(page);
    const request = frontendApiRequest();
    events.emit("request", request);

    // act
    events.emit("response", responseTo(request, 200));

    // assert
    expect(activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS - 1)).toBe(false);
    expect(activity.isIdle(1_000 + QUIET_AFTER_ANSWER_MS)).toBe(true);
  });

  it("dates each Frontend API request from when Clerk asked it", () => {
    // arrange
    readingClockAt(1_000);
    const { page, events } = browserPage();
    const activity = trackClerkFrontendActivity(page);

    // act
    events.emit("request", frontendApiRequest());
    const awaitedWhenSent = activity.awaitedNow();

    // assert
    expect(
      activity.hasNoAnswerDue(
        awaitedWhenSent,
        1_000 + ANSWER_DUE_WITHIN_MS - 1,
      ),
    ).toBe(false);
    expect(
      activity.hasNoAnswerDue(awaitedWhenSent, 1_000 + ANSWER_DUE_WITHIN_MS),
    ).toBe(true);
  });

  it("forgets Frontend API requests still awaited when a new main-frame document arrives", () => {
    // arrange
    const { page, events } = browserPage();
    const activity = trackClerkFrontendActivity(page);
    events.emit("request", frontendApiRequest());

    // act
    events.emit("response", responseTo(documentRequest(MAIN_FRAME), 200));

    // assert
    expect(activity.isIdle(10_000)).toBe(true);
  });

  it.each([
    ["a main-frame redirect", MAIN_FRAME, 302],
    ["a child-frame document", CHILD_FRAME, 200],
  ])(
    "keeps awaiting Frontend API requests after %s",
    (_label, frame, status) => {
      // arrange
      const { page, events } = browserPage();
      const activity = trackClerkFrontendActivity(page);
      events.emit("request", frontendApiRequest());

      // act
      events.emit("response", responseTo(documentRequest(frame), status));

      // assert
      expect(activity.isIdle(10_000)).toBe(false);
    },
  );

  it("ignores a request to another host and its answer", () => {
    // arrange
    readingClockAt(1_000);
    const { page, events } = browserPage();
    const activity = trackClerkFrontendActivity(page);
    const request = frontendApiRequest(`${APP_URL}/api/coach/exercises`);

    // act
    events.emit("request", request);
    events.emit("requestfinished", request);

    // assert
    expect(activity.isIdle(1_000)).toBe(true);
  });
});
