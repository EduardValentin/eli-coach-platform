// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { OwnSentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";
import { checkInFormAttachmentPath } from "~/bounded-contexts/programs/check-in-forms/public/paths";
import { viewerIsIn } from "~test-support/program-reader";

import { SentCheckInFormScreen } from "./sent-check-in-form-screen";

type SentForm = Extract<OwnSentCheckInFormView, { state: "form" }>;

const LIST = "/client/program/check-in-forms";
const FORM_PAGE = `${LIST}/form-1`;

const SENT: SentForm = {
  state: "form",
  sentAt: "2026-12-19T16:42:00.000Z",
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Every session done on the planned day.\nAdded a fourth walk.",
    wasHard: "<b>The last set</b> of squats.",
    pain: true,
    painWhere: "Left knee",
    painWhen: "Going down stairs",
    nutritionEase: 2,
    nutritionComment: null,
    anythingElse: null,
  },
  files: [
    {
      id: "photo-1",
      kind: "image",
      name: "IMG_2041.jpg",
      sizeBytes: 1_153_434,
    },
    { id: "photo-2", kind: "image", name: "IMG_2042.jpg", sizeBytes: 943_718 },
    { id: "pdf-1", kind: "pdf", name: "log-week-50.pdf", sizeBytes: 2_516_582 },
  ],
};

beforeEach(() => {
  viewerIsIn("Europe/Bucharest");
});

afterEach(cleanup);

function renderScreen(view: OwnSentCheckInFormView) {
  const router = createMemoryRouter(
    [{ element: <SentCheckInFormScreen view={view} />, path: FORM_PAGE }],
    { initialEntries: [FORM_PAGE] },
  );

  return render(<RouterProvider router={router} />);
}

function answerTo(question: string): HTMLElement {
  const answer = screen.getByText(question, {
    selector: "dt",
  }).nextElementSibling;
  if (!(answer instanceof HTMLElement)) {
    throw new Error(`No answer under ${question}`);
  }

  return answer;
}

describe("a check-in form she sent", () => {
  it("shows when it was sent and its four parts in order", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Check-in form" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sent Saturday, 19 December 2026 at 6:42 PM"),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "How your week felt",
      "Training",
      "Nutrition and notes",
      "Log pages",
    ]);
    expect(
      screen.getByRole("link", { name: "Sent check-in forms" }),
    ).toHaveAttribute("href", LIST);
  });

  it("shows each rating with its number out of 5", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    const ratings = [
      ["Overall", "4"],
      ["Energy", "3"],
      ["Sleep", "5"],
      ["Nutrition ease", "2"],
    ];
    for (const [label, value] of ratings) {
      const answer = answerTo(label ?? "");
      expect(answer.firstChild?.textContent).toBe(value);
      expect(within(answer).getByText("/ 5")).toBeInTheDocument();
    }
  });

  it("shows her answers under the form's own questions, as she typed them", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    expect(answerTo("Sessions done")).toHaveTextContent("3");
    expect(answerTo("What went well?").textContent).toBe(
      "Every session done on the planned day.\nAdded a fourth walk.",
    );
    expect(
      screen.getByText("<b>The last set</b> of squats."),
    ).toBeInTheDocument();
    expect(document.querySelector("b")).toBeNull();
    expect(answerTo("Any pain or discomfort?")).toHaveTextContent("Yes");
    expect(answerTo("Where do you feel it?")).toHaveTextContent("Left knee");
    expect(answerTo("When do you feel it?")).toHaveTextContent(
      "Going down stairs",
    );
  });

  it("leaves out where and when for a form without pain", () => {
    // arrange
    const view: SentForm = {
      ...SENT,
      answers: {
        ...SENT.answers,
        pain: false,
        painWhere: null,
        painWhen: null,
      },
    };

    // act
    renderScreen(view);

    // assert
    expect(answerTo("Any pain or discomfort?")).toHaveTextContent("No");
    expect(screen.queryByText("Where do you feel it?")).not.toBeInTheDocument();
    expect(screen.queryByText("When do you feel it?")).not.toBeInTheDocument();
  });

  it("reads an empty optional answer as not answered", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    expect(answerTo("Comment on nutrition")).toHaveTextContent("Not answered");
    expect(answerTo("Anything else for your coach?")).toHaveTextContent(
      "Not answered",
    );
  });

  it("lists her files in her order, opens a photo in the viewer across her photos and downloads a PDF", async () => {
    // arrange
    const user = userEvent.setup();
    renderScreen(SENT);
    const files = screen.getByRole("list", { name: "Log pages" });
    const opener = within(files).getByRole("button", {
      name: "IMG_2041.jpg, opens in the photo viewer",
    });

    // act
    await user.click(opener);
    const dialog = await screen.findByRole("dialog");
    const firstPosition = dialog.textContent;
    const firstSource = within(dialog)
      .getByRole("img", { name: "IMG_2041.jpg" })
      .getAttribute("src");
    await user.click(within(dialog).getByRole("button", { name: "Next" }));
    const secondPosition = dialog.textContent;
    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    // assert
    expect(
      within(files)
        .getAllByRole("listitem")
        .map((item) => within(item).getByText(/\.(jpg|pdf)$/).textContent),
    ).toEqual(["IMG_2041.jpg", "IMG_2042.jpg", "log-week-50.pdf"]);
    expect(
      within(files).getByRole("button", {
        name: "IMG_2042.jpg, opens in the photo viewer",
      }),
    ).toBeInTheDocument();
    const pdf = within(files).getByRole("link", {
      name: "log-week-50.pdf, downloads the PDF",
    });
    expect(pdf).toHaveAttribute("download");
    expect(pdf).toHaveAttribute("href", checkInFormAttachmentPath("pdf-1"));
    expect(firstSource).toBe(checkInFormAttachmentPath("photo-1"));
    expect(firstPosition).toContain("1 of 2");
    expect(secondPosition).toContain("2 of 2");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("stretches each file's control over its whole card so a tap anywhere on the card opens or downloads it", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    const files = screen.getByRole("list", { name: "Log pages" });
    const controls = [
      within(files).getByRole("button", {
        name: "IMG_2041.jpg, opens in the photo viewer",
      }),
      within(files).getByRole("link", {
        name: "log-week-50.pdf, downloads the PDF",
      }),
    ];
    for (const control of controls) {
      expect(control).toHaveClass("after:absolute", "after:inset-0");
      expect(control.closest("li")).toHaveClass("relative");
    }
  });

  it("says no log pages were attached", () => {
    // arrange
    const view: SentForm = { ...SENT, files: [] };

    // act
    renderScreen(view);

    // assert
    const logPages = screen.getByRole("heading", {
      level: 2,
      name: "Log pages",
    }).parentElement;
    expect(logPages).toHaveTextContent("No log pages attached.");
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("offers nothing to change", () => {
    // arrange
    const view = SENT;

    // act
    renderScreen(view);

    // assert
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^(Remove|Edit|Delete|Send)/ }),
    ).not.toBeInTheDocument();
  });

  it("says the form was not found and leads back to her sent forms", () => {
    // arrange
    const view: OwnSentCheckInFormView = { state: "not-found" };

    // act
    renderScreen(view);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Check-in form" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("We couldn't find this check-in form"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("It may not exist, or the link may be wrong."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to your sent check-in forms" }),
    ).toHaveAttribute("href", LIST);
  });
});
