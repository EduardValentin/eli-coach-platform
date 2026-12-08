import type { CardioSession } from "./program-content";

export class CardioEffort {
  static hasHardRounds(cardio: CardioSession): boolean {
    return cardio.segments.some(
      (segment) => segment.kind === "rounds" && segment.intensity === "hard",
    );
  }

  static isEasy(cardio: CardioSession): boolean {
    return cardio.segments.every(
      (segment) => segment.kind === "steady" && segment.intensity === "easy",
    );
  }
}
