import { describe, expect, it } from "vitest";

import {
  CREATED_AT,
  FIRST_PUBLISHED_AT,
  contentOf,
  snapshotOf,
} from "~test-support/version-documents";

import { FindPublishedProgramUseCase } from "./find-published-program-use-case";
import { Program } from "./program";

const CLIENT_ID = "client-1";
const PROGRAM_ID = "program-1";

function programOf(versions: ReturnType<typeof snapshotOf>[]): Program {
  return Program.reconstitute({
    id: PROGRAM_ID,
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "en",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some(({ status }) => status !== "draft")
      ? FIRST_PUBLISHED_AT
      : null,
    versions,
  });
}

function useCaseFor(program: Program | null) {
  return new FindPublishedProgramUseCase({
    programStorePort: { findByClientId: async () => program },
  });
}

const content = contentOf("Plan", []);

describe("FindPublishedProgramUseCase", () => {
  it("answers the program's id and day 1 once a version is published", async () => {
    // arrange
    const useCase = useCaseFor(
      programOf([snapshotOf(1, "published", content)]),
    );

    // act
    const answer = await useCase.execute({ clientId: CLIENT_ID });

    // assert
    expect(answer).toEqual({
      programId: PROGRAM_ID,
      dayOne: FIRST_PUBLISHED_AT,
    });
  });

  it("answers nothing for a client with no program", async () => {
    // arrange
    const useCase = useCaseFor(null);

    // act
    const answer = await useCase.execute({ clientId: CLIENT_ID });

    // assert
    expect(answer).toBeNull();
  });

  it("answers nothing while her only version is a draft", async () => {
    // arrange
    const useCase = useCaseFor(programOf([snapshotOf(1, "draft", content)]));

    // act
    const answer = await useCase.execute({ clientId: CLIENT_ID });

    // assert
    expect(answer).toBeNull();
  });

  it("keeps answering day 1 of version 1 while a later version is a draft", async () => {
    // arrange
    const useCase = useCaseFor(
      programOf([
        snapshotOf(1, "published", content),
        snapshotOf(2, "draft", content),
      ]),
    );

    // act
    const answer = await useCase.execute({ clientId: CLIENT_ID });

    // assert
    expect(answer).toEqual({
      programId: PROGRAM_ID,
      dayOne: FIRST_PUBLISHED_AT,
    });
  });
});
