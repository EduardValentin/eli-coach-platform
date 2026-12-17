import { describe, expect, it } from "vitest";

import {
  caretMargin,
  caretScrollDistance,
  keyboardInset,
} from "./controls-clearance";

describe("keeping the control row clear of a phone's keyboard", () => {
  it("lifts the row by the height the keyboard covers", () => {
    // arrange
    const windowHeight = 800;

    // act
    const insets = [
      keyboardInset(windowHeight, { height: 500, offsetTop: 0 }),
      keyboardInset(windowHeight, { height: 500, offsetTop: 20 }),
      keyboardInset(windowHeight, { height: 800, offsetTop: 0 }),
      keyboardInset(windowHeight, { height: 820, offsetTop: 0 }),
    ];

    // assert
    expect(insets).toEqual([300, 280, 0, 0]);
  });

  it("leaves 8px between the caret and the row", () => {
    // arrange
    const controlsHeight = 42;

    // act
    const margin = caretMargin(controlsHeight);

    // assert
    expect(margin).toBe(50);
  });

  it("scrolls only as far as puts the caret 8px above the row", () => {
    // arrange
    const controlsTop = 590;

    // act
    const distances = [600, 583, 582, 300].map((caretBottom) =>
      caretScrollDistance(caretBottom, controlsTop),
    );

    // assert
    expect(distances).toEqual([18, 1, 0, 0]);
  });
});
