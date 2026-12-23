import { describe, expect, it } from "vitest";

import type { CheckInFormDraft } from "./check-in-form-answers";
import {
  EMPTY_CHECK_IN_FORM_DRAFT,
  UNFINISHED_FORM_LIFETIME_MS,
  UnfinishedCheckInForm,
} from "./unfinished-check-in-form";

const CLIENT_ID = "8f9a2c41-3b7e-4d55-9c1a-6e2f0b7d4c02";
const SEND_ID = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";
const CHANGED_AT = new Date("2026-12-11T09:30:00.000Z");

function keptWith(answers: Partial<CheckInFormDraft>): CheckInFormDraft {
  return UnfinishedCheckInForm.kept({
    clientId: CLIENT_ID,
    sendId: SEND_ID,
    answers: { ...EMPTY_CHECK_IN_FORM_DRAFT, ...answers },
    changedAt: CHANGED_AT,
  }).toSnapshot().answers;
}

describe("UnfinishedCheckInForm.kept", () => {
  it.each([{ pain: false }, { pain: null }])(
    "drops where and when the pain was when her pain answer is $pain",
    ({ pain }) => {
      // act
      const answers = keptWith({
        pain,
        painWhere: "knee",
        painWhen: "squats",
      });

      // assert
      expect(answers).toMatchObject({ pain, painWhere: "", painWhen: "" });
    },
  );

  it("keeps where and when the pain was when she reports pain", () => {
    // act
    const answers = keptWith({
      pain: true,
      painWhere: "knee",
      painWhen: "squats",
    });

    // assert
    expect(answers).toMatchObject({
      pain: true,
      painWhere: "knee",
      painWhen: "squats",
    });
  });

  it("strips NUL characters from every text", () => {
    // act
    const answers = keptWith({
      wentWell: "a\u0000b",
      wasHard: "\u0000hard",
      pain: true,
      painWhere: "kn\u0000ee",
      painWhen: "squats\u0000",
      nutritionComment: "\u0000\u0000bread",
      anythingElse: "a\u0000w\u0000a\u0000y",
    });

    // assert
    expect(answers).toMatchObject({
      wentWell: "ab",
      wasHard: "hard",
      painWhere: "knee",
      painWhen: "squats",
      nutritionComment: "bread",
      anythingElse: "away",
    });
  });

  it("replaces unpaired surrogates and keeps paired ones", () => {
    // act
    const answers = keptWith({
      wentWell: "a\uD800b",
      wasHard: "\uDC00hard",
      anythingElse: "ok \uD83D\uDE00",
    });

    // assert
    expect(answers).toMatchObject({
      wentWell: "a\uFFFDb",
      wasHard: "\uFFFDhard",
      anythingElse: "ok \uD83D\uDE00",
    });
  });

  it("keeps answers a send would refuse, unchanged", () => {
    // arrange
    const wasHard = "x".repeat(3000);

    // act
    const answers = keptWith({
      sessionsDone: 150,
      overallFeeling: 9,
      wasHard,
    });

    // assert
    expect(answers).toMatchObject({
      sessionsDone: 150,
      overallFeeling: 9,
      wasHard,
    });
  });

  it("is under the send identity it was kept with, and under no other", () => {
    // act
    const unfinishedCheckInForm = UnfinishedCheckInForm.kept({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
      changedAt: CHANGED_AT,
    });

    // assert
    expect(unfinishedCheckInForm.isUnder(SEND_ID)).toBe(true);
    expect(
      unfinishedCheckInForm.isUnder("2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a"),
    ).toBe(false);
  });
});

describe("UnfinishedCheckInForm.started", () => {
  it("has no answers yet", () => {
    // act
    const unfinishedCheckInForm = UnfinishedCheckInForm.started({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      changedAt: CHANGED_AT,
    });

    // assert
    expect(unfinishedCheckInForm.toSnapshot()).toEqual({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
      changedAt: CHANGED_AT,
    });
  });
});

describe("UnfinishedCheckInForm#isGoneAt", () => {
  it("is gone 30 days after its last change, and not a millisecond before", () => {
    // arrange
    const unfinishedCheckInForm = UnfinishedCheckInForm.reconstitute({
      clientId: CLIENT_ID,
      sendId: SEND_ID,
      answers: EMPTY_CHECK_IN_FORM_DRAFT,
      changedAt: CHANGED_AT,
    });
    const goneAt = CHANGED_AT.getTime() + UNFINISHED_FORM_LIFETIME_MS;

    // act
    const beforeItsLifetimeEnds = unfinishedCheckInForm.isGoneAt(
      new Date(goneAt - 1),
    );
    const whenItsLifetimeEnds = unfinishedCheckInForm.isGoneAt(
      new Date(goneAt),
    );

    // assert
    expect(beforeItsLifetimeEnds).toBe(false);
    expect(whenItsLifetimeEnds).toBe(true);
  });
});

describe("UnfinishedCheckInForm.expiryCutoffAt", () => {
  it("is 30 days before the moment, so a form changed at it is gone", () => {
    // arrange
    const now = new Date("2027-01-10T09:30:00.000Z");

    // act
    const cutoff = UnfinishedCheckInForm.expiryCutoffAt(now);

    // assert
    expect(cutoff).toEqual(CHANGED_AT);
    expect(
      UnfinishedCheckInForm.reconstitute({
        clientId: CLIENT_ID,
        sendId: SEND_ID,
        answers: EMPTY_CHECK_IN_FORM_DRAFT,
        changedAt: cutoff,
      }).isGoneAt(now),
    ).toBe(true);
  });
});
