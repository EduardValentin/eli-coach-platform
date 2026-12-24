import { describe, expect, it, vi } from "vitest";

import type { ClientBellFacade } from "~/bounded-contexts/clients/public/client-bell-facade";

import { ClientsFormDueBellAdapter } from "./clients-form-due-bell-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const LAST_FORM_ID = "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01";
const AT = new Date("2026-12-18T06:00:00.000Z");

function clientBellFacadeRecording() {
  return {
    record: vi.fn().mockResolvedValue(undefined),
  } satisfies ClientBellFacade;
}

describe("ClientsFormDueBellAdapter", () => {
  it("records a check-in-form.due item for the client, once per last form she sent", async () => {
    // arrange
    const clientBellFacade = clientBellFacadeRecording();
    const bell = new ClientsFormDueBellAdapter(clientBellFacade);

    // act
    await bell.formDue({
      clientId: CLIENT_ID,
      lastFormId: LAST_FORM_ID,
      at: AT,
    });

    // assert
    expect(clientBellFacade.record).toHaveBeenCalledExactlyOnceWith({
      clientId: CLIENT_ID,
      kind: "check-in-form.due",
      facts: {},
      onceKey: `check-in-form:${CLIENT_ID}:after:${LAST_FORM_ID}:due`,
      arrivedAt: "2026-12-18T06:00:00.000Z",
    });
  });

  it("records the item of a client who has sent no form under a key of its own", async () => {
    // arrange
    const clientBellFacade = clientBellFacadeRecording();
    const bell = new ClientsFormDueBellAdapter(clientBellFacade);

    // act
    await bell.formDue({ clientId: CLIENT_ID, lastFormId: null, at: AT });

    // assert
    expect(clientBellFacade.record).toHaveBeenCalledExactlyOnceWith({
      clientId: CLIENT_ID,
      kind: "check-in-form.due",
      facts: {},
      onceKey: `check-in-form:${CLIENT_ID}:after:none:due`,
      arrivedAt: "2026-12-18T06:00:00.000Z",
    });
  });
});
