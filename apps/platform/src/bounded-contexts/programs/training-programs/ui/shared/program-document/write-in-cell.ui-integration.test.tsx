// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { WriteInCell } from "./write-in-cell";

describe("a write-in cell of the printed log", () => {
  afterEach(cleanup);

  it("draws the log surface on the sheet and hides it from a phone screen and from assistive technology", () => {
    // arrange
    const cell = <WriteInCell kind="entry" />;

    // act
    const { container } = render(cell);

    // assert
    const band = container.firstElementChild;
    expect(band).toHaveAttribute("aria-hidden", "true");
    expect(band).toHaveClass("bg-log-surface", "phone:hidden");
    expect(band).not.toHaveClass("max-sm:hidden");
  });
});
