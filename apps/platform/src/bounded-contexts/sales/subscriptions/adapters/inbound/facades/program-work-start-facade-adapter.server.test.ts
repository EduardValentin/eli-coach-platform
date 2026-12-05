import { describe, expect, it } from "vitest";

import type { ReadProgramWorkStartUseCase } from "~/bounded-contexts/sales/subscriptions/domain/coaching-subscription";
import type { UnitOfWork } from "~/shared/http/unit-of-work";

import { ProgramWorkStartFacadeAdapter } from "./program-work-start-facade-adapter.server";

function programWorkStartFacadeAdapterOver(workStart: Date | null) {
  const readClientIds: string[] = [];
  let unitsOfWorkOpened = 0;
  const readProgramWorkStartUseCase = {
    execute: async (clientId: string) => {
      readClientIds.push(clientId);

      return workStart;
    },
  } as unknown as ReadProgramWorkStartUseCase;
  const unitOfWork: UnitOfWork = async (work) => {
    unitsOfWorkOpened += 1;

    return work();
  };

  return {
    programWorkStartFacadeAdapter: new ProgramWorkStartFacadeAdapter({
      readProgramWorkStartUseCase,
      unitOfWork,
    }),
    readClientIds,
    unitsOfWorkOpened: () => unitsOfWorkOpened,
  };
}

describe("ProgramWorkStartFacadeAdapter", () => {
  it("answers the instant her program work may start as an ISO instant, naming the client it answers for", async () => {
    // arrange
    const { programWorkStartFacadeAdapter, readClientIds } =
      programWorkStartFacadeAdapterOver(new Date("2026-11-04T08:00:00.000Z"));

    // act
    const dto =
      await programWorkStartFacadeAdapter.programWorkStartOf("client-1");

    // assert
    expect(dto).toEqual({
      clientId: "client-1",
      workStartsAt: "2026-11-04T08:00:00.000Z",
    });
    expect(readClientIds).toEqual(["client-1"]);
  });

  it("answers no work start when she has none", async () => {
    // arrange
    const { programWorkStartFacadeAdapter } =
      programWorkStartFacadeAdapterOver(null);

    // act
    const dto =
      await programWorkStartFacadeAdapter.programWorkStartOf("client-1");

    // assert
    expect(dto).toEqual({ clientId: "client-1", workStartsAt: null });
  });

  it("reads inside a unit of work, so it joins the caller's", async () => {
    // arrange
    const { programWorkStartFacadeAdapter, unitsOfWorkOpened } =
      programWorkStartFacadeAdapterOver(null);

    // act
    await programWorkStartFacadeAdapter.programWorkStartOf("client-1");

    // assert
    expect(unitsOfWorkOpened()).toBe(1);
  });
});
