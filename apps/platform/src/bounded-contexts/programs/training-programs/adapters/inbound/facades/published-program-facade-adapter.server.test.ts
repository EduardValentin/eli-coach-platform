import { describe, expect, it, vi } from "vitest";

import type {
  FindPublishedProgramUseCase,
  ListPublishedProgramsUseCase,
} from "~/bounded-contexts/programs/training-programs/domain/program";

import { PublishedProgramFacadeAdapter } from "./published-program-facade-adapter.server";

const unusedListPublishedProgramsUseCase = {
  execute: vi.fn(),
} as unknown as ListPublishedProgramsUseCase;

describe("PublishedProgramFacadeAdapter", () => {
  it("answers day 1 as an ISO instant", async () => {
    // arrange
    const execute = vi.fn().mockResolvedValue({
      programId: "program-1",
      dayOne: new Date("2026-12-04T12:00:00.000Z"),
    });
    const adapter = new PublishedProgramFacadeAdapter({
      findPublishedProgramUseCase: {
        execute,
      } as unknown as FindPublishedProgramUseCase,
      listPublishedProgramsUseCase: unusedListPublishedProgramsUseCase,
      unitOfWork: (work) => work(),
    });

    // act
    const answer = await adapter.publishedProgramOf("client-1");

    // assert
    expect(answer).toEqual({
      programId: "program-1",
      dayOne: "2026-12-04T12:00:00.000Z",
    });
    expect(execute).toHaveBeenCalledWith({ clientId: "client-1" });
  });

  it("answers nothing when the use case finds no published program", async () => {
    // arrange
    const adapter = new PublishedProgramFacadeAdapter({
      findPublishedProgramUseCase: {
        execute: vi.fn().mockResolvedValue(null),
      } as unknown as FindPublishedProgramUseCase,
      listPublishedProgramsUseCase: unusedListPublishedProgramsUseCase,
      unitOfWork: (work) => work(),
    });

    // act
    const answer = await adapter.publishedProgramOf("client-1");

    // assert
    expect(answer).toBeNull();
  });

  it("answers every published program with day 1 as an ISO instant", async () => {
    // arrange
    const adapter = new PublishedProgramFacadeAdapter({
      findPublishedProgramUseCase: {
        execute: vi.fn(),
      } as unknown as FindPublishedProgramUseCase,
      listPublishedProgramsUseCase: {
        execute: vi.fn().mockResolvedValue([
          {
            clientId: "client-1",
            programId: "program-1",
            dayOne: new Date("2026-12-04T12:00:00.000Z"),
          },
        ]),
      } as unknown as ListPublishedProgramsUseCase,
      unitOfWork: (work) => work(),
    });

    // act
    const answer = await adapter.publishedPrograms();

    // assert
    expect(answer).toEqual([
      {
        clientId: "client-1",
        programId: "program-1",
        dayOne: "2026-12-04T12:00:00.000Z",
      },
    ]);
  });
});
