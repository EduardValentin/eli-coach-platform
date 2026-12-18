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
});
