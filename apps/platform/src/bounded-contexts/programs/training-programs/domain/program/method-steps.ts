const TYPED_STEP_NUMBER = /^\d+[.)](?:\s+|$)/;

/** The coach's instructions as steps: one for each written line, without the number she typed before it. */
export class MethodSteps {
  static of(instructions: string): string[] {
    return instructions
      .split(/\r?\n/)
      .map((line) => line.trim().replace(TYPED_STEP_NUMBER, ""))
      .filter((step) => step !== "");
  }
}
