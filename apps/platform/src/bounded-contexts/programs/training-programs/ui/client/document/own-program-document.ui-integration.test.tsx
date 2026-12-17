// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { examplePublishedPage } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnProgramDocumentView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { OwnProgramDocument } from "./own-program-document";

const APP_ADDRESS = "https://app.example/base";

const AWAITED_TEXT = "Eli is putting your program together.";

function documentView(): OwnProgramDocumentView {
  const { plan, reading } = examplePublishedPage();

  return {
    state: "document",
    document: {
      plan,
      reading: {
        ...reading,
        libraryExercises: reading.libraryExercises.map((exercise) =>
          exercise.id === "walk" ? { ...exercise, archived: true } : exercise,
        ),
      },
      changeNote: "",
      clientName: "Ana Pop",
      clientFirstName: "Ana",
      appAddress: APP_ADDRESS,
    },
  };
}

function renderDocument(view: OwnProgramDocumentView) {
  viewerIsIn("Europe/Bucharest");

  return render(
    <MemoryRouter>
      <OwnProgramDocument awaitedText={AWAITED_TEXT} view={view} />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("her program document", () => {
  it("frames her document with Back to your program", () => {
    // arrange
    const view = documentView();

    // act
    renderDocument(view);

    // assert
    expect(
      screen.getByRole("link", { name: "Back to your program" }),
    ).toHaveAttribute("href", CLIENT_PROGRAM_PATH);
    expect(
      screen.getByRole("button", { name: "Print or save as PDF" }),
    ).toBeInTheDocument();
  });

  it("says Your program is on its way with the line her Program page shows, and Back to your program", () => {
    // arrange
    const view: OwnProgramDocumentView = { state: "awaiting" };

    // act
    renderDocument(view);

    // assert
    const main = screen.getByRole("main");
    expect(
      within(main).getByText("Your program is on its way"),
    ).toBeInTheDocument();
    expect(within(main).getByText(AWAITED_TEXT)).toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Back to your program" }),
    ).toHaveAttribute("href", CLIENT_PROGRAM_PATH);
  });

  it("says This version isn't available with The link may be out of date. Your program shows the versions you can download. and Go to your program", () => {
    // arrange
    const view: OwnProgramDocumentView = { state: "unavailable" };

    // act
    renderDocument(view);

    // assert
    const main = screen.getByRole("main");
    expect(
      within(main).getByText("This version isn't available"),
    ).toBeInTheDocument();
    expect(
      within(main).getByText(
        "The link may be out of date. Your program shows the versions you can download.",
      ),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Go to your program" }),
    ).toHaveAttribute("href", CLIENT_PROGRAM_PATH);
  });

  it("leads every exercise name, an archived one included, to her exercise page by full address", () => {
    // arrange
    const view = documentView();

    // act
    renderDocument(view);

    // assert
    const [squat] = screen.getAllByRole("link", { name: "Back squat" });
    expect(squat).toHaveAttribute(
      "href",
      `${APP_ADDRESS}${ownExercisePath("squat")}`,
    );
    const [walk] = screen.getAllByRole("link", { name: "Treadmill walk" });
    expect(walk).toHaveAttribute(
      "href",
      `${APP_ADDRESS}${ownExercisePath("walk")}`,
    );
  });
});
