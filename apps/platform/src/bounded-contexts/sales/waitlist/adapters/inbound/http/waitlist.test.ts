import type { ClientLoaderFunctionArgs } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { waitlistJoinResponseSchema } from "~/bounded-contexts/sales/waitlist/public/waitlist";
import type {
  ConfirmWaitlistEntryUseCase,
  GetWaitlistUseCase,
  JoinWaitlistUseCase,
  ResolveConfirmationLinkUseCase,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { WAITLIST_CONFIRMATION_API_PATHS } from "~/bounded-contexts/sales/waitlist/public/paths";

import { handleHttpErrorResponse } from "~/shared/http/index.server";
import {
  waitlistContext,
  type WaitlistFeature,
} from "~/bounded-contexts/sales/waitlist/adapters/inbound/http/context.server";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";

import { action, clientLoader, loader, shouldRevalidate } from "./waitlist";
import {
  action as confirmationAction,
  loader as confirmationLoader,
} from "./waitlist-confirmation";
import {
  action as resolutionAction,
  loader as resolutionLoader,
} from "./waitlist-confirmation-resolution";
import { WaitlistController } from "./waitlist-controller.server";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

function createJoinRequest(options: {
  email: string;
  turnstileToken?: string;
}): Request {
  const body = new URLSearchParams({ email: options.email });

  if (options.turnstileToken) {
    body.set("cf-turnstile-response", options.turnstileToken);
  }

  return new Request("http://localhost/api/waitlist", {
    body,
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    method: "POST",
  });
}

function createBotVerifier(status: "verified" | "rejected" | "unavailable") {
  return {
    verifySubmission: vi.fn().mockResolvedValue({ status }),
  };
}

function createController(
  executions: {
    confirmEntry?: ReturnType<typeof vi.fn>;
    getWaitlist?: ReturnType<typeof vi.fn>;
    joinWaitlist?: ReturnType<typeof vi.fn>;
    resolveLink?: ReturnType<typeof vi.fn>;
  },
  botVerifier = createBotVerifier("verified"),
) {
  return new WaitlistController({
    botVerifierPort: botVerifier,
    getWaitlistUseCase: {
      execute: executions.getWaitlist ?? vi.fn(),
    } as unknown as GetWaitlistUseCase,
    joinWaitlistUseCase: {
      execute: executions.joinWaitlist ?? vi.fn(),
    } as unknown as JoinWaitlistUseCase,
    confirmWaitlistEntryUseCase: {
      execute: executions.confirmEntry ?? vi.fn(),
    } as unknown as ConfirmWaitlistEntryUseCase,
    resolveConfirmationLinkUseCase: {
      execute: executions.resolveLink ?? vi.fn(),
    } as unknown as ResolveConfirmationLinkUseCase,
  });
}

function createTokenRequest(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
}

function confirmationRouteArgs(options: {
  controller: Partial<WaitlistController>;
  method: string;
  path: string;
}) {
  return createRequestArgs({
    contexts: [
      contextEntry(waitlistContext, {
        waitlistController: options.controller,
      } as unknown as WaitlistFeature),
    ],
    request: new Request(`http://localhost${options.path}`, {
      method: options.method,
    }),
  });
}

function serializeCapturedLoggerArguments(argumentsList: unknown[][]): string {
  return JSON.stringify(argumentsList, (_key, value: unknown) => {
    if (value instanceof Error) {
      return {
        cause: value.cause,
        message: value.message,
        name: value.name,
        params: (value as Error & { params?: unknown }).params,
        stack: value.stack,
      };
    }

    return value;
  });
}

describe("waitlist API route", () => {
  it("routes a join submission to the waitlist controller on the request context", async () => {
    // arrange
    const response = Response.json({ success: true }, { status: 201 });
    const join = vi.fn().mockResolvedValue(response);
    const args = createRequestArgs({
      contexts: [
        contextEntry(waitlistContext, {
          waitlistController: { join },
        } as unknown as WaitlistFeature),
      ],
      request: new Request("http://localhost/api/waitlist", { method: "POST" }),
    });

    // act
    const actionResponse = action(args);

    // assert
    await expect(actionResponse).resolves.toBe(response);
    expect(join).toHaveBeenCalledTimes(1);
  });

  it("rejects a join submission using the wrong method", async () => {
    // arrange
    const join = vi.fn();
    const args = createRequestArgs({
      contexts: [
        contextEntry(waitlistContext, {
          waitlistController: { join },
        } as unknown as WaitlistFeature),
      ],
      request: new Request("http://localhost/api/waitlist", { method: "PUT" }),
    });

    // act
    const actionResponse = await action(args);

    // assert
    expect(actionResponse.status).toBe(405);
    expect(actionResponse.headers.get("allow")).toBe("GET, HEAD, POST");
    expect(join).not.toHaveBeenCalled();
  });

  it("routes a read to the waitlist controller on the request context", async () => {
    // arrange
    const response = Response.json({ enabled: true });
    const respondWithWaitlist = vi.fn().mockResolvedValue(response);
    const args = createRequestArgs({
      contexts: [
        contextEntry(waitlistContext, {
          waitlistController: { respondWithWaitlist },
        } as unknown as WaitlistFeature),
      ],
      request: new Request("http://localhost/api/waitlist"),
    });

    // act
    const loaderResponse = loader(args);

    // assert
    await expect(loaderResponse).resolves.toBe(response);
  });

  it("never re-reads the waitlist on a revalidation", () => {
    // arrange
    // act
    const revalidates = shouldRevalidate();

    // assert
    expect(revalidates).toBe(false);
  });

  it("hands a failed read to the fetcher as data", async () => {
    // arrange
    const args = {
      serverLoader: () => Promise.reject(new Response(null, { status: 500 })),
    } as unknown as ClientLoaderFunctionArgs;

    // act
    const outcome = (await clientLoader(args)) as Response;

    // assert
    expect(outcome.status).toBe(500);
    await expect(outcome.json()).resolves.toEqual({
      httpStatus: 500,
      status: "refused",
    });
  });
});

describe("WaitlistController", () => {
  it("answers the waitlist snapshot as JSON that is never cached", async () => {
    // arrange
    const snapshot = {
      enabled: true,
      offer: activeOffer,
      reducedPricingPlaces: { remaining: 9, total: 10 },
    };
    const waitlistController = createController({
      getWaitlist: vi.fn().mockResolvedValue(snapshot),
    });

    // act
    const response = await waitlistController.respondWithWaitlist();

    // assert
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(snapshot);
  });

  it("rejects waitlist submissions that fail bot verification before joining", async () => {
    // arrange
    const joinWaitlist = vi.fn();
    const botVerifier = createBotVerifier("rejected");
    const waitlistController = createController({ joinWaitlist }, botVerifier);

    // act
    const response = await handleHttpErrorResponse(() =>
      waitlistController.join(createJoinRequest({ email: "eli@example.com" })),
    );
    const body = waitlistJoinResponseSchema.parse(await response.json());

    // assert
    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      success: false,
      error: { code: "bot_verification_failed" },
    });
    if (body.success) {
      throw new Error("Expected bot verification to reject the submission.");
    }
    expect(body.error.message.trim().length).toBeGreaterThan(0);
    expect(botVerifier.verifySubmission).toHaveBeenCalledWith({
      action: "waitlist_join",
      remoteIp: null,
      token: null,
    });
    expect(joinWaitlist).not.toHaveBeenCalled();
  });

  it("answers a refused subaddress with the email error shape an invalid email gets", async () => {
    // arrange
    const joinWaitlist = vi
      .fn()
      .mockResolvedValue({ status: "subaddress_refused" });
    const waitlistController = createController({ joinWaitlist });

    // act
    const response = await handleHttpErrorResponse(() =>
      waitlistController.join(
        createJoinRequest({ email: "eli+launch@example.com" }),
      ),
    );
    const body = waitlistJoinResponseSchema.parse(await response.json());

    // assert
    expect(response.status).toBe(400);
    expect(body).toEqual({
      success: false,
      error: {
        code: "email_subaddress_refused",
        message: "Unable to process waitlist signup.",
      },
    });
  });

  it("reports bot verification infrastructure failures as server errors", async () => {
    // arrange
    const joinWaitlist = vi.fn();
    const botVerifier = createBotVerifier("unavailable");
    const waitlistController = createController({ joinWaitlist }, botVerifier);

    // act
    const response = await handleHttpErrorResponse(() =>
      waitlistController.join(createJoinRequest({ email: "eli@example.com" })),
    );
    const body = waitlistJoinResponseSchema.parse(await response.json());

    // assert
    expect(response.status).toBe(500);
    expect(body).toMatchObject({
      success: false,
      error: { code: "server_error" },
    });
    expect(joinWaitlist).not.toHaveBeenCalled();
  });

  it("verifies the Turnstile token before persisting the waitlist signup", async () => {
    // arrange
    const joinWaitlist = vi.fn().mockResolvedValue({
      status: "registered",
    });
    const botVerifier = createBotVerifier("verified");
    const waitlistController = createController({ joinWaitlist }, botVerifier);

    // act
    const response = await handleHttpErrorResponse(() =>
      waitlistController.join(
        createJoinRequest({
          email: "eli@example.com",
          turnstileToken: "valid-turnstile-token",
        }),
      ),
    );

    // assert
    expect(response.status).toBe(201);
    expect(botVerifier.verifySubmission).toHaveBeenCalledWith({
      action: "waitlist_join",
      remoteIp: null,
      token: "valid-turnstile-token",
    });
    expect(joinWaitlist).toHaveBeenCalledWith({
      adSource: {
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        utmContent: null,
        utmTerm: null,
      },
      email: "eli@example.com",
    });
    await expect(response.json()).resolves.toEqual({ success: true });
  });

  it("returns public success for duplicate signups and logs a privacy-safe signal", async () => {
    // arrange
    const warning = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const waitlistController = createController({
      joinWaitlist: vi.fn().mockResolvedValue({
        status: "already_registered",
      }),
    });

    try {
      // act
      const response = await handleHttpErrorResponse(() =>
        waitlistController.join(
          createJoinRequest({
            email: "eli@example.com",
            turnstileToken: "valid-turnstile-token",
          }),
        ),
      );
      const body = waitlistJoinResponseSchema.parse(await response.json());

      // assert
      expect(response.status).toBe(201);
      expect(body).toEqual({ success: true });
      expect(warning).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          emailHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        }),
      );
      expect(JSON.stringify(warning.mock.calls)).not.toContain(
        "eli@example.com",
      );
    } finally {
      warning.mockRestore();
    }
  });

  it("returns a server error signup response when joining fails unexpectedly", async () => {
    // arrange
    const waitlistController = createController({
      joinWaitlist: vi
        .fn()
        .mockRejectedValue(new Error("database unavailable")),
    });

    // act
    const response = await handleHttpErrorResponse(() =>
      waitlistController.join(
        createJoinRequest({
          email: "eli@example.com",
          turnstileToken: "valid-turnstile-token",
        }),
      ),
    );
    const body = waitlistJoinResponseSchema.parse(await response.json());

    // assert
    expect(response.status).toBe(500);
    expect(body).toMatchObject({
      success: false,
      error: { code: "server_error" },
    });
    if (body.success) {
      throw new Error("Expected the controller to return a server error.");
    }
    expect(body.error.message.trim().length).toBeGreaterThan(0);
  });

  it("does not log submitted email derivatives or failure details when joining fails", async () => {
    // arrange
    const email = "privacy-regression@example.com";
    const nestedError = Object.assign(
      new Error(`nested failure for ${email}`),
      {
        params: [email],
      },
    );
    const repositoryError = Object.assign(
      new Error(`query failed for ${email}`),
      {
        cause: nestedError,
        params: [email],
      },
    );
    const errorLogger = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const waitlistController = createController({
      joinWaitlist: vi.fn().mockRejectedValue(repositoryError),
    });

    try {
      // act
      const response = await handleHttpErrorResponse(() =>
        waitlistController.join(
          createJoinRequest({
            email,
            turnstileToken: "valid-turnstile-token",
          }),
        ),
      );

      // assert
      expect(response.status).toBe(500);
      expect(errorLogger).toHaveBeenCalledWith(expect.any(String), {
        errorCategory: "waitlist_join_failure",
      });
      const capturedLoggerArguments = serializeCapturedLoggerArguments(
        errorLogger.mock.calls,
      );
      expect(capturedLoggerArguments).not.toContain(email);
      expect(capturedLoggerArguments).not.toContain("emailHash");
      expect(capturedLoggerArguments).not.toContain(repositoryError.message);
      expect(capturedLoggerArguments).not.toContain(nestedError.message);
      expect(capturedLoggerArguments).not.toContain('"cause"');
    } finally {
      errorLogger.mockRestore();
    }
  });

  it("still lets unexpected waitlist failures bubble to the route fallback", async () => {
    // arrange
    const repositoryFailure = new Error("database unavailable");
    const waitlistController = createController({
      getWaitlist: vi.fn().mockRejectedValue(repositoryFailure),
    });

    // act
    const waitlist = waitlistController.getWaitlist();

    // assert
    await expect(waitlist).rejects.toBe(repositoryFailure);
  });

  it("returns parsed waitlist runtime data when the use case succeeds", async () => {
    // arrange
    const waitlistController = createController({
      getWaitlist: vi.fn().mockResolvedValue({
        reducedPricingPlaces: { remaining: 10, total: 10 },
        enabled: true,
        offer: activeOffer,
      }),
    });

    // act
    const waitlist = await waitlistController.getWaitlist();

    // assert
    expect(waitlist).toEqual({
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: true,
      offer: activeOffer,
    });
  });
});

describe("waitlist confirmation API routes", () => {
  it.each([
    [
      resolutionAction,
      WAITLIST_CONFIRMATION_API_PATHS.resolution,
      "resolveConfirmationLink",
    ],
    [
      confirmationAction,
      WAITLIST_CONFIRMATION_API_PATHS.confirmation,
      "confirm",
    ],
  ] as const)(
    "routes a POST to %s to the controller's %s",
    async (action, path, operation) => {
      // arrange
      const response = Response.json({ state: "invalid" });
      const controller = {
        confirm: vi.fn().mockResolvedValue(response),
        resolveConfirmationLink: vi.fn().mockResolvedValue(response),
      };

      // act
      const actionResponse = await action(
        confirmationRouteArgs({ controller, method: "POST", path }),
      );

      // assert
      expect(actionResponse).toBe(response);
      expect(controller[operation]).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [resolutionAction, WAITLIST_CONFIRMATION_API_PATHS.resolution],
    [confirmationAction, WAITLIST_CONFIRMATION_API_PATHS.confirmation],
  ] as const)("refuses a PUT to %s", async (action, path) => {
    // arrange
    const controller = { confirm: vi.fn(), resolveConfirmationLink: vi.fn() };

    // act
    const response = await action(
      confirmationRouteArgs({ controller, method: "PUT", path }),
    );

    // assert
    expect(response.status).toBe(405);
    expect(controller.confirm).not.toHaveBeenCalled();
    expect(controller.resolveConfirmationLink).not.toHaveBeenCalled();
  });

  it.each([
    [resolutionLoader, WAITLIST_CONFIRMATION_API_PATHS.resolution],
    [confirmationLoader, WAITLIST_CONFIRMATION_API_PATHS.confirmation],
  ] as const)(
    "refuses a GET to %s, so opening the address changes nothing",
    async (loader, path) => {
      // arrange
      const controller = { confirm: vi.fn(), resolveConfirmationLink: vi.fn() };

      // act
      const response = await loader(
        confirmationRouteArgs({ controller, method: "GET", path }),
      );

      // assert
      expect(response.status).toBe(405);
      expect(controller.confirm).not.toHaveBeenCalled();
    },
  );
});

describe("WaitlistController confirmation", () => {
  it.each(["ready", "reserved", "regular", "invalid"] as const)(
    "answers the %s resolution of the posted token without caching",
    async (state) => {
      // arrange
      const resolveLink = vi.fn().mockResolvedValue({ state });
      const waitlistController = createController({ resolveLink });

      // act
      const response = await waitlistController.resolveConfirmationLink(
        createTokenRequest(WAITLIST_CONFIRMATION_API_PATHS.resolution, {
          token: "raw-token",
        }),
      );

      // assert
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      await expect(response.json()).resolves.toEqual({ state });
      expect(resolveLink).toHaveBeenCalledWith("raw-token");
    },
  );

  it.each(["reserved", "regular", "invalid"] as const)(
    "answers the %s outcome of confirming the posted token",
    async (state) => {
      // arrange
      const confirmEntry = vi.fn().mockResolvedValue({ state });
      const waitlistController = createController({ confirmEntry });

      // act
      const response = await waitlistController.confirm(
        createTokenRequest(WAITLIST_CONFIRMATION_API_PATHS.confirmation, {
          token: "raw-token",
        }),
      );

      // assert
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ state });
      expect(confirmEntry).toHaveBeenCalledWith("raw-token");
    },
  );

  it.each(["resolveConfirmationLink", "confirm"] as const)(
    "refuses a %s body without a token",
    async (operation) => {
      // arrange
      const confirmEntry = vi.fn();
      const resolveLink = vi.fn();
      const waitlistController = createController({
        confirmEntry,
        resolveLink,
      });

      // act
      const response = await waitlistController[operation](
        createTokenRequest(WAITLIST_CONFIRMATION_API_PATHS.confirmation, {
          link: "raw-token",
        }),
      );

      // assert
      expect(response.status).toBe(400);
      expect(confirmEntry).not.toHaveBeenCalled();
      expect(resolveLink).not.toHaveBeenCalled();
    },
  );

  it.each(["resolveConfirmationLink", "confirm"] as const)(
    "answers a %s failure with a JSON server error",
    async (operation) => {
      // arrange
      const failure = vi.fn().mockRejectedValue(new Error("database down"));
      const errorLogger = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const waitlistController = createController({
        confirmEntry: failure,
        resolveLink: failure,
      });

      // act
      const response = await handleHttpErrorResponse(() =>
        waitlistController[operation](
          createTokenRequest(WAITLIST_CONFIRMATION_API_PATHS.confirmation, {
            token: "raw-token",
          }),
        ),
      );

      // assert
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "server_error" },
      });
      errorLogger.mockRestore();
    },
  );
});
