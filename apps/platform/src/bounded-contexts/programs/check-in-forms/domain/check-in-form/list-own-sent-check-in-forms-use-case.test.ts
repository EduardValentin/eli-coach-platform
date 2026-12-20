import { describe, expect, it, vi } from "vitest";

import type { SentFormMoment } from "./check-in-form";
import { ListOwnSentCheckInFormsUseCase } from "./list-own-sent-check-in-forms-use-case";

const CLIENTS: Record<string, string> = { "subject-her": "client-her" };

const MOMENTS: SentFormMoment[] = [
  { id: "form-newer", sentAt: new Date("2026-12-19T16:42:00.000Z") },
  { id: "form-older", sentAt: new Date("2026-12-11T05:15:00.000Z") },
];

function createUseCase() {
  const listSentMomentsOf = vi
    .fn<(clientId: string) => Promise<SentFormMoment[]>>()
    .mockImplementation(async (clientId) =>
      clientId === "client-her" ? MOMENTS : [],
    );

  return {
    listSentMomentsOf,
    listOwnSentCheckInFormsUseCase: new ListOwnSentCheckInFormsUseCase({
      ownClientPort: {
        clientIdOf: async (subject) => CLIENTS[subject] ?? null,
      },
      checkInFormsPort: { listSentMomentsOf },
    }),
  };
}

describe("ListOwnSentCheckInFormsUseCase", () => {
  it("lists her own sent forms as the port gives them", async () => {
    // arrange
    const { listOwnSentCheckInFormsUseCase, listSentMomentsOf } =
      createUseCase();

    // act
    const moments = await listOwnSentCheckInFormsUseCase.execute({
      authSubjectId: "subject-her",
    });

    // assert
    expect(moments).toEqual(MOMENTS);
    expect(listSentMomentsOf).toHaveBeenCalledExactlyOnceWith("client-her");
  });

  it("lists nothing for an account that is no client", async () => {
    // arrange
    const { listOwnSentCheckInFormsUseCase, listSentMomentsOf } =
      createUseCase();

    // act
    const moments = await listOwnSentCheckInFormsUseCase.execute({
      authSubjectId: "subject-coach",
    });

    // assert
    expect(moments).toEqual([]);
    expect(listSentMomentsOf).not.toHaveBeenCalled();
  });
});
