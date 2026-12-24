import { describe, expect, it } from "vitest";

import type {
  PublishedProgramDto,
  PublishedProgramFacade,
} from "~/bounded-contexts/programs/training-programs/public/published-program-facade";

import { TrainingProgramsPublishedProgramAdapter } from "./training-programs-published-program-adapter.server";

function publishedProgramFacadeOver(published: PublishedProgramDto | null) {
  const asked: string[] = [];
  const publishedProgramFacade: PublishedProgramFacade = {
    publishedProgramOf: async (clientId) => {
      asked.push(clientId);

      return published;
    },
    publishedPrograms: async () => [],
  };

  return { publishedProgramFacade, asked };
}

describe("TrainingProgramsPublishedProgramAdapter.findFor", () => {
  it("reads day 1 as a date and nothing for a client with no published program", async () => {
    // arrange
    const published = publishedProgramFacadeOver({
      programId: "program-1",
      dayOne: "2026-12-04T12:00:00.000Z",
    });
    const unpublished = publishedProgramFacadeOver(null);
    const publishedAdapter = new TrainingProgramsPublishedProgramAdapter(
      published.publishedProgramFacade,
    );
    const unpublishedAdapter = new TrainingProgramsPublishedProgramAdapter(
      unpublished.publishedProgramFacade,
    );

    // act
    const program = await publishedAdapter.findFor("client-1");
    const none = await unpublishedAdapter.findFor("client-2");

    // assert
    expect(program).toEqual({
      programId: "program-1",
      dayOne: new Date("2026-12-04T12:00:00.000Z"),
    });
    expect(none).toBeNull();
    expect(published.asked).toEqual(["client-1"]);
    expect(unpublished.asked).toEqual(["client-2"]);
  });
});

describe("TrainingProgramsPublishedProgramAdapter.listAll", () => {
  it("reads each client's day 1 as a date", async () => {
    // arrange
    const adapter = new TrainingProgramsPublishedProgramAdapter({
      publishedProgramOf: async () => null,
      publishedPrograms: async () => [
        {
          clientId: "client-1",
          programId: "program-1",
          dayOne: "2026-12-04T12:00:00.000Z",
        },
      ],
    });

    // act
    const programs = await adapter.listAll();

    // assert
    expect(programs).toEqual([
      { clientId: "client-1", dayOne: new Date("2026-12-04T12:00:00.000Z") },
    ]);
  });
});
