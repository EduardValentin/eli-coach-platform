// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { exampleDocumentPlan } from "~test-support/published-program-page";

import { DocumentGlance } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-glance";
import {
  documentReadingOf,
  type DocumentReading,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-reading";

import { DocumentWordingProvider } from "./document-wording";
import { IntensityValue } from "./intensity-value";
import { SetMark } from "./set-mark";

function englishReading(): DocumentReading {
  const { plan, reading } = exampleDocumentPlan();

  return documentReadingOf({
    plan,
    reading: { ...reading, language: "en" },
    changeNote: "",
    clientName: "Ana Pop",
    clientFirstName: "Ana",
  });
}

afterEach(() => {
  cleanup();
});

describe("the document's wording", () => {
  it("heads the glance Your program at a glance outside any document", () => {
    // arrange
    const reading = englishReading();

    // act
    render(<DocumentGlance reading={reading} />);

    // assert
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Your program at a glance",
      }),
    ).toBeInTheDocument();
  });

  it("heads the glance Your program at a glance inside an English document", () => {
    // arrange
    const reading = englishReading();

    // act
    render(
      <DocumentWordingProvider language="en">
        <DocumentGlance reading={reading} />
      </DocumentWordingProvider>,
    );

    // assert
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Your program at a glance",
      }),
    ).toBeInTheDocument();
  });

  it("names a warm-up set and an intensity in English outside any document", () => {
    // arrange
    const mark = <SetMark kind="warm-up" number={1} />;
    const intensity = <IntensityValue intensity="moderate" />;

    // act
    render(
      <>
        {mark}
        {intensity}
      </>,
    );

    // assert
    expect(screen.getByText("Warm-up set 1")).toBeInTheDocument();
    expect(screen.getByText("W")).toBeInTheDocument();
    expect(screen.getByText("Moderate")).toBeInTheDocument();
  });

  it("keys the glance's check-in weekday and names its blocks in English inside an English document", () => {
    // arrange
    const reading = englishReading();

    // act
    render(
      <DocumentWordingProvider language="en">
        <DocumentGlance reading={reading} />
      </DocumentWordingProvider>,
    );

    // assert
    expect(
      screen.getByRole("list", { name: "Plan blocks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Foundation weeks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Check-in form day, every two weeks, on /),
    ).toBeInTheDocument();
  });
});
