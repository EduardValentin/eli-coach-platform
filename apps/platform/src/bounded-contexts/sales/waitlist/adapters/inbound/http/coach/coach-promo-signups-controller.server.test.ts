import { describe, expect, it, vi } from "vitest";
import type { ResolvedSession } from "~/bounded-contexts/access/public/session";

import { createRequestArgs } from "~/composition-root/test-support/request-args";

import { CoachPromoSignupsController } from "./coach-promo-signups-controller.server";

const SIGNED_UP_AT = new Date("2026-12-01T09:30:00.000Z");

describe("CoachPromoSignupsController#loadSignups", () => {
  it("refuses before reading when the account is not the coach", async () => {
    // arrange
    const { controller, listPromoSignups } = createController({});

    // act
    const thrown = await captureThrown(() =>
      controller.loadSignups(
        coachArgs({
          account: { authSubjectId: "user_1", id: "acct_1", role: "CLIENT" },
        }),
      ),
    );

    // assert
    expect((thrown as Response).status).toBe(403);
    expect(listPromoSignups).not.toHaveBeenCalled();
  });

  it("carries every sign-up with an ISO sign-up time", async () => {
    // arrange
    const { controller } = createController({
      listing: {
        status: "listed",
        signups: [
          {
            id: 7,
            email: "ana@example.com",
            promo: { id: "all-bundles-launch-1", name: "Launch waitlist" },
            signedUpAt: SIGNED_UP_AT,
            status: "reduced-price",
          },
          {
            id: 8,
            email: "mara@example.com",
            promo: { id: "spring-1", name: "spring-1" },
            signedUpAt: SIGNED_UP_AT,
            status: "not-confirmed",
          },
        ],
      },
    });

    // act
    const roster = await controller.loadSignups(coachArgs({}));

    // assert
    expect(roster).toEqual({
      signups: [
        {
          id: 7,
          email: "ana@example.com",
          promo: { id: "all-bundles-launch-1", name: "Launch waitlist" },
          signedUpAt: "2026-12-01T09:30:00.000Z",
          status: "reduced-price",
        },
        {
          id: 8,
          email: "mara@example.com",
          promo: { id: "spring-1", name: "spring-1" },
          signedUpAt: "2026-12-01T09:30:00.000Z",
          status: "not-confirmed",
        },
      ],
    });
  });

  it("answers signups null when the read is unavailable", async () => {
    // arrange
    const { controller } = createController({
      listing: { status: "unavailable" },
    });

    // act
    const roster = await controller.loadSignups(coachArgs({}));

    // assert
    expect(roster).toEqual({ signups: null });
  });
});

function createController(outcomes: { listing?: unknown }) {
  const listPromoSignups = vi.fn().mockResolvedValue(outcomes.listing);
  const controller = new CoachPromoSignupsController({
    listPromoSignupsUseCase: { execute: listPromoSignups } as never,
  });

  return { controller, listPromoSignups };
}

function coachArgs(options: {
  account?: Extract<ResolvedSession, { kind: "authenticated" }>["account"];
}) {
  return createRequestArgs({
    portal: {
      appBasePath: "/",
      publicAppUrl: "https://evoa.fit",
      signInUrl: "https://accounts.evoa.fit/sign-in",
    },
    session: {
      account: options.account ?? {
        authSubjectId: "user_coach",
        id: "acct_coach",
        role: "COACH",
      },
      kind: "authenticated",
    },
    request: new Request("https://evoa.fit/coach/promos"),
  });
}

async function captureThrown(thunk: () => unknown): Promise<unknown> {
  try {
    await thunk();
  } catch (error) {
    return error;
  }

  throw new Error("Expected the call to throw.");
}
