// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pageOf } from "../lib/list-paging";
import { StepPager } from "./step-pager";

afterEach(() => {
  cleanup();
});

function renderPager(paging: { page: number; total: number }) {
  const onPage = vi.fn();
  const page = pageOf(
    Array.from({ length: paging.total }, (_, index) => index),
    { page: paging.page, perPage: 10 },
  );
  const view = render(<StepPager onPage={onPage} page={page} />);

  return { onPage, view };
}

function PagedNumbers() {
  const [page, setPage] = useState(1);
  const numbers = Array.from({ length: 34 }, (_, index) => index);

  return (
    <StepPager onPage={setPage} page={pageOf(numbers, { page, perPage: 10 })} />
  );
}

function previousButton() {
  return screen.getByRole("button", { name: "Go to previous page" });
}

function nextButton() {
  return screen.getByRole("button", { name: "Go to next page" });
}

describe("StepPager", () => {
  it("says which run of the list is shown", () => {
    // arrange, act
    renderPager({ page: 1, total: 34 });

    // assert
    expect(screen.getByText("Showing 1–10 of 34")).toBeInTheDocument();
  });

  it("announces the run shown after the page changes", async () => {
    // arrange
    const user = userEvent.setup();
    render(<PagedNumbers />);

    // act
    await user.click(nextButton());

    // assert
    expect(screen.getByRole("status")).toHaveTextContent("Showing 11–20 of 34");
    expect(nextButton()).toHaveFocus();
  });

  it("keeps Previous in place but leading nowhere on the first page", async () => {
    // arrange
    const user = userEvent.setup();
    const { onPage } = renderPager({ page: 1, total: 34 });

    // act
    await user.click(previousButton());

    // assert
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
    expect(previousButton()).toHaveFocus();
    expect(onPage).not.toHaveBeenCalled();
  });

  it("asks for the following page from Next", async () => {
    // arrange
    const user = userEvent.setup();
    const { onPage } = renderPager({ page: 1, total: 34 });

    // act
    await user.click(nextButton());

    // assert
    expect(nextButton()).not.toHaveAttribute("aria-disabled");
    expect(onPage).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("asks for the preceding page from Previous", async () => {
    // arrange
    const user = userEvent.setup();
    const { onPage } = renderPager({ page: 3, total: 34 });

    // act
    await user.click(previousButton());

    // assert
    expect(onPage).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("keeps Next in place but leading nowhere on the last page", async () => {
    // arrange
    const user = userEvent.setup();
    const { onPage } = renderPager({ page: 4, total: 34 });

    // act
    await user.click(nextButton());

    // assert
    expect(nextButton()).toHaveAttribute("aria-disabled", "true");
    expect(onPage).not.toHaveBeenCalled();
  });

  it("is absent at ten items or fewer", () => {
    // arrange, act
    const { view } = renderPager({ page: 1, total: 10 });

    // assert
    expect(view.container).toBeEmptyDOMElement();
  });
});
