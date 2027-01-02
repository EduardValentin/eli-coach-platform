import { describe, expect, it } from "vitest";

import { cookingMethodLabelOf } from "./cooking-methods";

describe("cookingMethodLabelOf", () => {
  it("answers the label of a method the library knows", () => {
    expect(cookingMethodLabelOf("pan-fried")).toBe("Pan-fried");
  });

  it.each(["smoked", "constructor"])(
    "answers %s as it was kept, which names no method",
    (method) => {
      expect(cookingMethodLabelOf(method)).toBe(method);
    },
  );
});
