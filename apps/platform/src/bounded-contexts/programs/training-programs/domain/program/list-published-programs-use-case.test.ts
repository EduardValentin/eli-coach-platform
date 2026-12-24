import { describe, expect, it } from "vitest";

import { ListPublishedProgramsUseCase } from "./list-published-programs-use-case";

describe("ListPublishedProgramsUseCase", () => {
  it("answers every client's published program with its day 1", async () => {
    // arrange
    const published = [
      {
        clientId: "client-1",
        programId: "program-1",
        dayOne: new Date("2026-12-04T12:00:00.000Z"),
      },
      {
        clientId: "client-2",
        programId: "program-2",
        dayOne: new Date("2026-12-07T09:30:00.000Z"),
      },
    ];
    const useCase = new ListPublishedProgramsUseCase({
      programStorePort: { listPublished: async () => published },
    });

    // act
    const answer = await useCase.execute();

    // assert
    expect(answer).toEqual(published);
  });
});
