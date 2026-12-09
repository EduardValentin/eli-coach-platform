import { describe, expect, it } from "vitest";

import { CardioEffort } from "./cardio-effort";
import type {
  CardioIntensity,
  CardioSegment,
  CardioSession,
} from "./program-content";

function steady(intensity: CardioIntensity): CardioSegment {
  return {
    id: `steady-${intensity}`,
    kind: "steady",
    exerciseId: "bike",
    minutes: 20,
    intensity,
  };
}

function rounds(intensity: CardioIntensity): CardioSegment {
  return {
    id: `rounds-${intensity}`,
    kind: "rounds",
    items: [{ id: "item", exerciseId: "burpee", workSeconds: 30 }],
    easySeconds: 60,
    restBetweenRoundsSeconds: 0,
    rounds: 6,
    intensity,
  };
}

function cardio(...segments: CardioSegment[]): CardioSession {
  return { id: "c1", originId: "c1", name: "Cardio", segments };
}

describe("CardioEffort hasHardRounds", () => {
  it.each([
    ["rounds at hard intensity", cardio(steady("easy"), rounds("hard")), true],
    ["rounds at moderate intensity", cardio(rounds("moderate")), false],
    ["rounds at easy intensity", cardio(rounds("easy")), false],
    ["steady work at hard intensity", cardio(steady("hard")), false],
    ["no segments", cardio(), false],
  ])("reads %s as %s", (_, session, expected) => {
    // act
    const found = CardioEffort.hasHardRounds(session);

    // assert
    expect(found).toBe(expected);
  });
});

describe("CardioEffort isEasy", () => {
  it.each([
    ["steady work at easy intensity", cardio(steady("easy")), true],
    ["no segments", cardio(), true],
    [
      "steady easy work beside steady moderate work",
      cardio(steady("easy"), steady("moderate")),
      false,
    ],
    ["rounds at easy intensity", cardio(rounds("easy")), false],
  ])("reads %s as %s", (_, session, expected) => {
    // act
    const found = CardioEffort.isEasy(session);

    // assert
    expect(found).toBe(expected);
  });
});
