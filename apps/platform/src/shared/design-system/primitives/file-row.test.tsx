// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { FileRow, FileSize } from "./file-row";

afterEach(() => {
  cleanup();
});

describe("FileRow", () => {
  it("shows the preview hidden from assistive technology, the name and the status, and the action last", () => {
    // arrange
    // act
    const { container } = render(
      <FileRow
        action={<button type="button">Remove</button>}
        name="page-1.jpg"
        preview={<svg data-testid="preview" />}
        status={<FileSize sizeBytes={2048} />}
      />,
    );

    // assert
    expect(
      screen.getByTestId("preview").closest("[aria-hidden]"),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("page-1.jpg")).toBeVisible();
    expect(screen.getByText("2 KB")).toBeVisible();
    expect(container.firstElementChild?.lastElementChild).toBe(
      screen.getByRole("button", { name: "Remove" }),
    );
  });

  it("clips the preview to its tile", () => {
    // arrange
    // act
    render(
      <FileRow name="a.jpg" preview={<i data-testid="preview" />} status="" />,
    );

    // assert
    expect(screen.getByTestId("preview").parentElement).toHaveClass(
      "size-10",
      "overflow-hidden",
    );
  });

  it("truncates a long name to one line", () => {
    // arrange
    // act
    render(
      <FileRow name={"very-long-name".repeat(20)} preview={null} status="" />,
    );

    // assert
    expect(screen.getByText(/^very-long-name/)).toHaveClass("truncate");
  });
});
