import type { ShouldRevalidateFunctionArgs } from "react-router";
import { describe, expect, it, vi } from "vitest";

import {
  waitlistContext,
  type WaitlistFeature,
} from "~/bounded-contexts/sales/public/request-context";
import {
  contextEntry,
  createRequestArgs,
} from "~/composition-root/test-support/request-args";
import { SAMPLE_PROMO_SIGNUPS } from "~test-support/promo-signups";

import { loader, shouldRevalidate } from "./promo-signups";

const PROMOS_URL = "http://localhost/coach/promos";

describe("coach promo sign-ups page loader", () => {
  it("carries the roster the coach controller reads for this request", async () => {
    // arrange
    const roster = { signups: [...SAMPLE_PROMO_SIGNUPS] };
    const loadSignups = vi.fn().mockResolvedValue(roster);
    const args = createLoaderArguments(loadSignups);

    // act
    const loaded = await loader(args);

    // assert
    expect(loaded).toEqual(roster);
    expect(loadSignups).toHaveBeenCalledWith(args);
  });

  it("leaves the denial the portal guard raises alone", async () => {
    // arrange
    const loadSignups = vi
      .fn()
      .mockRejectedValue(new Response("Forbidden", { status: 403 }));

    // act
    const loading = loader(createLoaderArguments(loadSignups));

    // assert
    await expect(loading).rejects.toMatchObject({ status: 403 });
  });
});

describe("coach promo sign-ups page revalidation", () => {
  it("answers a search change without the server", () => {
    // arrange
    const change = {
      currentUrl: new URL(`${PROMOS_URL}?q=a`),
      defaultShouldRevalidate: true,
      nextUrl: new URL(`${PROMOS_URL}?q=ab`),
    } as ShouldRevalidateFunctionArgs;

    // act
    const revalidates = shouldRevalidate(change);

    // assert
    expect(revalidates).toBe(false);
  });

  it("re-reads the sign-ups on an ordinary navigation", () => {
    // arrange
    const arrival = {
      currentUrl: new URL("http://localhost/coach"),
      defaultShouldRevalidate: true,
      nextUrl: new URL(PROMOS_URL),
    } as ShouldRevalidateFunctionArgs;

    // act
    const revalidates = shouldRevalidate(arrival);

    // assert
    expect(revalidates).toBe(true);
  });
});

function createLoaderArguments(loadSignups: ReturnType<typeof vi.fn>) {
  const waitlist = {
    coachPromoSignupsController: { loadSignups },
  } as unknown as WaitlistFeature;

  return createRequestArgs({
    contexts: [contextEntry(waitlistContext, waitlist)],
    request: new Request(PROMOS_URL),
  });
}
