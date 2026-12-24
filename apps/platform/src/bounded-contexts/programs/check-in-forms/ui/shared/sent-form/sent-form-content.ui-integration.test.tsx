// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { SentCheckInFormView } from "~/bounded-contexts/programs/check-in-forms/public/own-sent-check-in-forms";

import { SentFormContent } from "./sent-form-content";

const FORM: SentCheckInFormView = {
  sentAt: "2026-12-08T16:42:00.000Z",
  answers: {
    overallFeeling: 4,
    energy: 3,
    sleep: 5,
    sessionsDone: 3,
    wentWell: "Every session done.",
    wasHard: "Early mornings.",
    pain: true,
    painWhere: null,
    painWhen: null,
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
    { id: "pdf-1", kind: "pdf", name: "log-week-50.pdf", sizeBytes: 2_516_582 },
  ],
};

afterEach(cleanup);

function renderContent(
  props: Partial<ComponentProps<typeof SentFormContent>> = {},
) {
  return render(
    <SentFormContent
      form={FORM}
      ratingsClassName="grid"
      wording={{
        feelingsTitle: "How the week felt",
        photosPrivacy: "Only the two of you can see these.",
      }}
      {...props}
    />,
  );
}

describe("the content of a sent check-in form", () => {
  it("heads its four parts alone and in order, the first as its reader calls it", () => {
    // arrange, act
    renderContent();

    // assert
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "How the week felt",
      "Training",
      "Nutrition and notes",
      "Log pages",
    ]);
  });

  it("puts its reader's lead before the four parts", () => {
    // arrange, act
    renderContent({ lead: <h2>Read this first</h2> });

    // assert
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "Read this first",
      "How the week felt",
      "Training",
      "Nutrition and notes",
      "Log pages",
    ]);
  });

  it("keeps every part roomy under a second-level heading unless told otherwise", () => {
    // arrange, act
    renderContent();

    // assert
    const parts = screen.getAllByRole("region");
    expect(parts).toHaveLength(4);
    for (const part of parts) {
      expect(part).toHaveClass("p-5", "sm:p-6");
      expect(part.parentElement).toHaveClass("gap-6");
    }
  });

  it("applies a compact density and a third-level heading to every part", () => {
    // arrange, act
    renderContent({ density: "compact", headingLevel: "h3" });

    // assert
    const parts = screen.getAllByRole("region");
    expect(
      parts.map(
        (part) => within(part).getByRole("heading", { level: 3 }).textContent,
      ),
    ).toEqual([
      "How the week felt",
      "Training",
      "Nutrition and notes",
      "Log pages",
    ]);
    for (const part of parts) {
      expect(part).toHaveClass("p-4");
      expect(part).not.toHaveClass("p-5");
      expect(part).not.toHaveClass("sm:p-6");
      expect(part.parentElement).toHaveClass("gap-3");
      expect(part.parentElement).not.toHaveClass("gap-6");
    }
  });

  it("asks where and when only of a form with pain", () => {
    // arrange, act
    const withPain = renderContent();
    const whereWithPain = screen.queryByText("Where do you feel it?");
    withPain.unmount();
    renderContent({
      form: { ...FORM, answers: { ...FORM.answers, pain: false } },
    });

    // assert
    expect(whereWithPain).not.toBeNull();
    expect(screen.queryByText("Where do you feel it?")).not.toBeInTheDocument();
    expect(screen.queryByText("When do you feel it?")).not.toBeInTheDocument();
  });

  it("reads each empty optional answer as not answered", () => {
    // arrange, act
    renderContent();

    // assert
    const unanswered = screen
      .getAllByText("Not answered")
      .map((answer) => answer.closest("dd")?.previousElementSibling);
    expect(unanswered.map((question) => question?.textContent)).toEqual([
      "Where do you feel it?",
      "When do you feel it?",
      "Comment on nutrition",
      "Anything else for your coach?",
    ]);
  });

  it("says no log pages are attached", () => {
    // arrange, act
    renderContent({ form: { ...FORM, files: [] } });

    // assert
    expect(screen.getByText("No log pages attached.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("describes the open photo viewer with who can see the photos", async () => {
    // arrange
    const user = userEvent.setup();
    renderContent();

    // act
    await user.click(
      screen.getByRole("button", {
        name: "IMG_2041.jpg, opens in the photo viewer",
      }),
    );

    // assert
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(
      "Only the two of you can see these.",
    );
  });

  it("puts its reader's action beside each file, and nothing when there is none", () => {
    // arrange, act
    const withAction = renderContent({
      fileAction: (file) => <button type="button">Keep {file.name}</button>,
    });
    const actions = screen
      .getAllByRole("listitem")
      .map((row) => within(row).getByRole("button", { name: /^Keep/ }));
    const names = actions.map((action) => action.textContent);
    withAction.unmount();
    renderContent();

    // assert
    expect(names).toEqual(["Keep IMG_2041.jpg", "Keep log-week-50.pdf"]);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});
