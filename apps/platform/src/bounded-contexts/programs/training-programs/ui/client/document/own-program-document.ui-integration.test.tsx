// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { exampleDocumentPlan } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import {
  CLIENT_PROGRAM_PATH,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type {
  OwnProgramDocumentView,
  ProgramDocumentContent,
} from "~/bounded-contexts/programs/training-programs/public/program-document";

import { OwnProgramDocument } from "./own-program-document";

const APP_ADDRESS = "https://app.example/base";

const AWAITED_TEXT = "Eli is putting your program together.";

function documentView(
  plan: ProgramDocumentContent["plan"] = exampleDocumentPlan().plan,
): OwnProgramDocumentView {
  const { reading } = exampleDocumentPlan();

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

function documentViewPublishedAt(instant: string): OwnProgramDocumentView {
  const { plan } = exampleDocumentPlan();

  return documentView({ ...plan, dayOne: instant, publishedAt: instant });
}

function documentTree(view: OwnProgramDocumentView) {
  return (
    <MemoryRouter>
      <OwnProgramDocument awaitedText={AWAITED_TEXT} view={view} />
    </MemoryRouter>
  );
}

function documentTextOf(root: ParentNode): string {
  const programDocument = root.querySelector("[data-program-document]");
  if (!programDocument) throw new Error("No program document in the page");

  return programDocument.textContent ?? "";
}

function renderDocument(view: OwnProgramDocumentView) {
  viewerIsIn("Europe/Bucharest");

  return render(documentTree(view));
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

  it("shows a viewer in Bucharest exactly what the server sent, in the dates of UTC", () => {
    // arrange
    viewerIsIn("Europe/Bucharest");
    const tree = documentTree(
      documentViewPublishedAt("2027-01-03T22:30:00.000Z"),
    );
    const served = document.createElement("div");
    served.innerHTML = renderToString(tree);

    // act
    const { container } = render(tree);

    // assert
    expect(documentTextOf(container)).toBe(documentTextOf(served));
    expect(container).toHaveTextContent("published 3 January 2027");
    expect(container.querySelector("[aria-current]")).toBeNull();
    expect(
      container.querySelector("#program-at-a-glance"),
    ).not.toHaveTextContent(/today|this week/i);
  });
});
