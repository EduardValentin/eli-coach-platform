import { describe, expect, it } from "vitest";

import type { ProgramWorkStartFacade } from "~/bounded-contexts/sales/public/program-work-start-facade";

import { SalesProgramWorkStartAdapter } from "./sales-program-work-start-adapter.server";

function programWorkStartFacadeOver(workStartsAt: string | null) {
  const asked: string[] = [];
  const programWorkStartFacade: ProgramWorkStartFacade = {
    programWorkStartOf: async (clientId) => {
      asked.push(clientId);

      return { clientId, workStartsAt };
    },
  };

  return { programWorkStartFacade, asked };
}

describe("SalesProgramWorkStartAdapter.workStartOf", () => {
  it("answers the instant the sales facade gives, asking it for the client it was given", async () => {
    // arrange
    const { programWorkStartFacade, asked } = programWorkStartFacadeOver(
      "2026-11-04T08:00:00.000Z",
    );
    const salesProgramWorkStartAdapter = new SalesProgramWorkStartAdapter(
      programWorkStartFacade,
    );

    // act
    const workStart =
      await salesProgramWorkStartAdapter.workStartOf("client-1");

    // assert
    expect(workStart).toEqual(new Date("2026-11-04T08:00:00.000Z"));
    expect(asked).toEqual(["client-1"]);
  });

  it("answers nothing when the sales facade gives no work start", async () => {
    // arrange
    const { programWorkStartFacade } = programWorkStartFacadeOver(null);
    const salesProgramWorkStartAdapter = new SalesProgramWorkStartAdapter(
      programWorkStartFacade,
    );

    // act
    const workStart =
      await salesProgramWorkStartAdapter.workStartOf("client-1");

    // assert
    expect(workStart).toBeNull();
  });
});
