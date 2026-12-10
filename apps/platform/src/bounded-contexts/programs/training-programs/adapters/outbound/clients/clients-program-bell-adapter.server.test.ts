import { describe, expect, it, vi } from "vitest";

import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";

import { ClientsProgramBellAdapter } from "./clients-program-bell-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const PROGRAM_ID = "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01";

describe("ClientsProgramBellAdapter", () => {
  it("records a program.published item for the client, once per program version", async () => {
    // arrange
    const clientBellFacade = {
      record: vi.fn().mockResolvedValue(undefined),
    } satisfies ClientBellFacade;
    const bell = new ClientsProgramBellAdapter(clientBellFacade);

    // act
    await bell.programPublished({
      clientId: CLIENT_ID,
      programId: PROGRAM_ID,
      versionNumber: 2,
      publication: "later",
      at: new Date("2026-12-10T09:00:00.000Z"),
    });

    // assert
    expect(clientBellFacade.record).toHaveBeenCalledExactlyOnceWith({
      clientId: CLIENT_ID,
      kind: "program.published",
      facts: { publication: "later" },
      onceKey: `program:${PROGRAM_ID}:version:2:published`,
      arrivedAt: "2026-12-10T09:00:00.000Z",
    });
  });
});
