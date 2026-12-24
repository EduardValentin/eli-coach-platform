import { describe, expect, it, vi } from "vitest";

import type { CoachBellFacade } from "~/bounded-contexts/clients/public/coach-bell-facade";
import { checkInFormSentFactsSchema } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-bell";

import { ClientsFormSentBellAdapter } from "./clients-form-sent-bell-adapter.server";

const CLIENT_ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const FORM_ID = "0b5f2f0e-3a1c-4c47-9a57-8f2d7f1e6a01";
const SENT_AT = new Date("2026-12-24T22:30:00.000Z");

function coachBellFacadeRecording() {
  return {
    record: vi.fn().mockResolvedValue(undefined),
  } satisfies CoachBellFacade;
}

describe("ClientsFormSentBellAdapter", () => {
  it("records a check-in-form.sent item for the coach, once per form, holding who sent it and whether she reported pain", async () => {
    // arrange
    const coachBellFacade = coachBellFacadeRecording();
    const bell = new ClientsFormSentBellAdapter(coachBellFacade);

    // act
    await bell.record({
      formId: FORM_ID,
      clientId: CLIENT_ID,
      clientName: "Ana Pop",
      pain: "reported",
      sentAt: SENT_AT,
    });

    // assert
    expect(coachBellFacade.record).toHaveBeenCalledExactlyOnceWith({
      kind: "check-in-form.sent",
      facts: {
        formId: FORM_ID,
        clientId: CLIENT_ID,
        clientName: "Ana Pop",
        pain: "reported",
      },
      onceKey: `check-in-form:${FORM_ID}:sent`,
      arrivedAt: "2026-12-24T22:30:00.000Z",
    });
  });

  it("records the facts its public schema reads", async () => {
    // arrange
    const coachBellFacade = coachBellFacadeRecording();
    const bell = new ClientsFormSentBellAdapter(coachBellFacade);

    // act
    await bell.record({
      formId: FORM_ID,
      clientId: CLIENT_ID,
      clientName: "",
      pain: "none",
      sentAt: SENT_AT,
    });

    // assert
    const [item] = coachBellFacade.record.mock.calls[0] ?? [];
    expect(checkInFormSentFactsSchema.parse(item?.facts)).toEqual({
      formId: FORM_ID,
      clientId: CLIENT_ID,
      clientName: "",
      pain: "none",
    });
  });
});
