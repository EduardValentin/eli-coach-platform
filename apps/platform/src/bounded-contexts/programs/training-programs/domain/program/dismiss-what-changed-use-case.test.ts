import { describe, expect, it } from "vitest";

import { DismissWhatChangedUseCase } from "./dismiss-what-changed-use-case";
import { Program } from "./program";
import type { ProgramContent } from "./program-content";
import type { ProgramVersionSnapshot } from "./program-version";
import type { WhatChangedDismissal } from "./what-changed-dismissals-port";

const CREATED_AT = new Date("2026-11-20T09:00:00.000Z");
const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const NOW = new Date("2026-12-17T08:00:00.000Z");
const AUTH_SUBJECT_ID = "auth-subject-1";
const CLIENT_ID = "client-1";

const CONTENT: ProgramContent = {
  header: { title: "", focus: "", personalNote: "" },
  plan: { blocks: [] },
  nutritionNotes: "",
  lifestyleNotes: "",
};

function versionOf(
  number: number,
  status: ProgramVersionSnapshot["status"],
): ProgramVersionSnapshot {
  return {
    number,
    status,
    content: CONTENT,
    guideTexts: {},
    changeNote: "",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    publishedAt: status === "draft" ? null : PUBLISHED_AT,
  };
}

function programWith(versions: ProgramVersionSnapshot[]): Program {
  return Program.reconstitute({
    id: "program-1",
    clientId: CLIENT_ID,
    goal: "Build muscle",
    level: "beginner",
    language: "ro",
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    dayOne: versions.some((version) => version.status !== "draft")
      ? PUBLISHED_AT
      : null,
    versions,
  });
}

type Arrangement = {
  clientId?: string | null;
  program?: Program | null;
  versionNumber?: number;
};

function dismissWhatChanged({
  clientId = CLIENT_ID,
  program = null,
  versionNumber = 2,
}: Arrangement = {}) {
  const recorded: WhatChangedDismissal[] = [];
  const useCase = new DismissWhatChangedUseCase({
    ownClientPort: { clientIdOf: async () => clientId },
    programStorePort: { findByClientId: async () => program },
    whatChangedDismissalsPort: {
      record: async (dismissal) => {
        recorded.push(dismissal);
      },
    },
    clockPort: { now: () => NOW },
  });

  return {
    recorded,
    dismiss: () =>
      useCase.execute({ authSubjectId: AUTH_SUBJECT_ID, versionNumber }),
  };
}

describe("DismissWhatChangedUseCase", () => {
  it("records her dismissal of her published version at the clock's moment", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded"),
      versionOf(2, "published"),
    ]);
    const { dismiss, recorded } = dismissWhatChanged({ program });

    // act
    const answer = await dismiss();

    // assert
    expect(answer).toBe("dismissed");
    expect(recorded).toEqual([
      { programId: "program-1", versionNumber: 2, dismissedAt: NOW },
    ]);
  });

  it("records a dismissal of a superseded version", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded"),
      versionOf(2, "published"),
    ]);
    const { dismiss, recorded } = dismissWhatChanged({
      program,
      versionNumber: 1,
    });

    // act
    const answer = await dismiss();

    // assert
    expect(answer).toBe("dismissed");
    expect(recorded).toEqual([
      { programId: "program-1", versionNumber: 1, dismissedAt: NOW },
    ]);
  });

  it("answers an unknown version for a draft's number and records nothing", async () => {
    // arrange
    const program = programWith([
      versionOf(1, "superseded"),
      versionOf(2, "published"),
      versionOf(3, "draft"),
    ]);
    const { dismiss, recorded } = dismissWhatChanged({
      program,
      versionNumber: 3,
    });

    // act
    const answer = await dismiss();

    // assert
    expect(answer).toBe("unknown-version");
    expect(recorded).toEqual([]);
  });

  it("answers an unknown version for a number her program does not have and records nothing", async () => {
    // arrange
    const program = programWith([versionOf(1, "published")]);
    const { dismiss, recorded } = dismissWhatChanged({
      program,
      versionNumber: 9,
    });

    // act
    const answer = await dismiss();

    // assert
    expect(answer).toBe("unknown-version");
    expect(recorded).toEqual([]);
  });

  it.each<[string, Arrangement]>([
    ["no client", { clientId: null }],
    ["no program", { program: null }],
  ])(
    "answers an unknown version for an account with %s and records nothing",
    async (_case, arrangement) => {
      // arrange
      const { dismiss, recorded } = dismissWhatChanged(arrangement);

      // act
      const answer = await dismiss();

      // assert
      expect(answer).toBe("unknown-version");
      expect(recorded).toEqual([]);
    },
  );
});
