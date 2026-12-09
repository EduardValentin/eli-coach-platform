import type { Page } from "@playwright/test";
import { describe, expect, it, vi } from "vitest";

import { saveDraftRequestSchema } from "~/bounded-contexts/clients/client-profile/public/onboarding";

import { PortalRequests } from "./portal-requests";

describe("PortalRequests.saveOnboardingDraft", () => {
  it("sends a draft the onboarding draft route can read", async () => {
    // arrange
    const put = vi.fn(async () => ({
      status: () => 200,
      text: async () => "{}",
    }));
    const page = { request: { put } } as unknown as Page;

    // act
    await new PortalRequests(page).saveOnboardingDraft();

    // assert
    expect(put).toHaveBeenCalledTimes(1);
    expect(
      saveDraftRequestSchema.safeParse(
        (put.mock.calls[0] as unknown as [string, { data: unknown }])[1].data,
      ).success,
    ).toBe(true);
  });
});
