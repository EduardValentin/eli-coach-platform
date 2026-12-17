// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { exampleDocumentPlan } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import { exerciseEditorPath } from "~/bounded-contexts/programs/exercise-library/public/paths";
import { programPagePath } from "~/bounded-contexts/programs/training-programs/public/paths";
import type {
  CoachProgramDocumentView,
  ProgramDocumentContent,
} from "~/bounded-contexts/programs/training-programs/public/program-document";

import { CoachProgramDocument } from "./coach-program-document";

const CLIENT = {
  clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
  firstName: "Ana",
  lastName: "Pop",
  gender: "female",
} as const;

const APP_ADDRESS = "https://app.example/base";

function documentView(
  plan: ProgramDocumentContent["plan"] = exampleDocumentPlan().plan,
): CoachProgramDocumentView {
  const { reading } = exampleDocumentPlan();

  return {
    state: "document",
    client: CLIENT,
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

function draftView({
  coachingEnded,
}: {
  coachingEnded: boolean;
}): CoachProgramDocumentView {
  return { state: "draft", client: CLIENT, coachingEnded, versionNumber: 3 };
}

function documentViewPublishedAt(instant: string): CoachProgramDocumentView {
  const { plan } = exampleDocumentPlan();

  return documentView({ ...plan, dayOne: instant, publishedAt: instant });
}

function documentTree(view: CoachProgramDocumentView) {
  return (
    <MemoryRouter>
      <CoachProgramDocument view={view} />
    </MemoryRouter>
  );
}

function documentTextOf(root: ParentNode): string {
  const programDocument = root.querySelector("[data-program-document]");
  if (!programDocument) throw new Error("No program document in the page");

  return programDocument.textContent ?? "";
}

function renderDocument(view: CoachProgramDocumentView) {
  viewerIsIn("Europe/Bucharest");

  return render(documentTree(view));
}

afterEach(cleanup);

describe("the coach's program document", () => {
  it("frames the document with Back to Ana's program", () => {
    // arrange
    const view = documentView();

    // act
    renderDocument(view);

    // assert
    expect(
      screen.getByRole("link", { name: "Back to Ana's program" }),
    ).toHaveAttribute("href", programPagePath(CLIENT.clientId));
    expect(
      screen.getByRole("button", { name: "Print or save as PDF" }),
    ).toBeInTheDocument();
  });

  it("says A draft gets its document when you publish it, with Version 3 is still a draft. Publish it and its document is ready to print.", () => {
    // arrange
    const view = draftView({ coachingEnded: false });

    // act
    renderDocument(view);

    // assert
    const main = screen.getByRole("main");
    expect(
      within(main).getByText("A draft gets its document when you publish it"),
    ).toBeInTheDocument();
    expect(
      within(main).getByText(
        "Version 3 is still a draft. Publish it and its document is ready to print.",
      ),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Back to Ana's program" }),
    ).toHaveAttribute("href", programPagePath(CLIENT.clientId));
  });

  it("stops after Version 3 is still a draft. once her coaching has ended", () => {
    // arrange
    const view = draftView({ coachingEnded: true });

    // act
    renderDocument(view);

    // assert
    expect(
      screen.getByText("Version 3 is still a draft.", { exact: true }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Publish it/)).not.toBeInTheDocument();
  });

  it("says This version isn't available with Go to Ana's program", () => {
    // arrange
    const view: CoachProgramDocumentView = {
      state: "unavailable",
      client: CLIENT,
    };

    // act
    renderDocument(view);

    // assert
    const main = screen.getByRole("main");
    expect(
      within(main).getByText("This version isn't available"),
    ).toBeInTheDocument();
    expect(
      within(main).getByText(
        "The link may be out of date. The program lists every version and its document.",
      ),
    ).toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Go to Ana's program" }),
    ).toHaveAttribute("href", programPagePath(CLIENT.clientId));
  });

  it("leads an exercise name to that exercise in her library by full address, and leaves an archived one as plain text", () => {
    // arrange
    const view = documentView();

    // act
    renderDocument(view);

    // assert
    const [link] = screen.getAllByRole("link", { name: "Back squat" });
    expect(link).toHaveAttribute(
      "href",
      `${APP_ADDRESS}${exerciseEditorPath("squat")}`,
    );
    expect(screen.getAllByText("Treadmill walk").length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("link", { name: "Treadmill walk" }),
    ).not.toBeInTheDocument();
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
