// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CheckInDayNote } from "./check-in-day-note";

afterEach(cleanup);

describe("the check-in form day note", () => {
  it.each([
    [1, "Send your form."],
    [2, "Send your form with photos of your log pages from week 1."],
    [3, "Send your form with photos of your log pages from weeks 1 and 2."],
    [9, "Send your form with photos of your log pages from weeks 7 and 8."],
  ])("words week %s of the plan", (weekOfPlan, sentence) => {
    // arrange
    render(<CheckInDayNote weekOfPlan={weekOfPlan} />);

    // act
    const note = screen.getByText(/Check-in form day\./).closest("p");

    // assert
    expect(note).toHaveTextContent(`Check-in form day. ${sentence}`);
    if (weekOfPlan === 1) expect(note).not.toHaveTextContent("log pages");
  });

  it("says the check-in form day in the document's size with the same words", () => {
    // arrange
    const weekOfPlan = 3;

    // act
    render(<CheckInDayNote size="document" weekOfPlan={weekOfPlan} />);

    // assert
    const note = screen.getByText(/Check-in form day\./).closest("p");
    expect(note).toHaveTextContent(
      "Check-in form day. Send your form with photos of your log pages from weeks 1 and 2.",
    );
    expect(note).toHaveClass("text-document-table");
  });
});
