import type {
  CardioSession,
  RoundsSegment,
  SteadySegment,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

export function steadySegment(
  overrides: Partial<SteadySegment> = {},
): SteadySegment {
  return {
    id: "steady",
    kind: "steady",
    exerciseId: "rower",
    minutes: 10,
    intensity: "moderate",
    ...overrides,
  };
}

export function roundsSegment(
  overrides: Partial<RoundsSegment> = {},
): RoundsSegment {
  return {
    id: "rounds",
    kind: "rounds",
    items: [{ id: "item", exerciseId: "burpee", workSeconds: 30 }],
    easySeconds: 0,
    restBetweenRoundsSeconds: 0,
    rounds: 1,
    intensity: "hard",
    ...overrides,
  };
}

export function cardioSession(
  overrides: Partial<CardioSession> = {},
): CardioSession {
  return {
    id: "cardio",
    originId: "cardio",
    name: "Cardio",
    segments: [],
    ...overrides,
  };
}
