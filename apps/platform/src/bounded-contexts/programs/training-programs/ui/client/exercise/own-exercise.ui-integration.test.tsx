// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useParams } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LibraryExercise } from "~/bounded-contexts/programs/training-programs/domain/program";
import {
  CLIENT_PROGRAM_PATH,
  CLIENT_EXERCISE_ROUTE_SEGMENT,
  ownExercisePath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { OwnExerciseView } from "~/bounded-contexts/programs/training-programs/public/program-document";

import { OwnExercise } from "./own-exercise";

const VIDEO_PATH = "/api/client/program/exercises/squat/video/clip";

const SQUAT: LibraryExercise = {
  id: "squat",
  name: "Back squat",
  type: "resistance",
  unit: "reps",
  perSide: false,
  pattern: "squat",
  role: "main-compound",
  primaryMuscles: ["Quadriceps", "Glutes"],
  secondaryMuscles: ["Hamstrings"],
  equipment: ["Barbell"],
  tags: [],
  cues: "Brace, then sit between the hips.",
  videoPath: VIDEO_PATH,
  archived: false,
};

const GOBLET: LibraryExercise = {
  ...SQUAT,
  id: "goblet",
  name: "Goblet squat",
  primaryMuscles: [],
  equipment: ["Dumbbells", "Bench"],
  cues: "",
  videoPath: null,
};

const SQUAT_VIEW: OwnExerciseView = {
  state: "exercise",
  exercise: SQUAT,
  cues: ["Brace, then sit between the hips.", "Drive up through the floor."],
  swaps: [GOBLET],
};

const GOBLET_VIEW: OwnExerciseView = {
  state: "exercise",
  exercise: GOBLET,
  cues: [],
  swaps: [],
};

const NOT_FOUND: OwnExerciseView = { state: "not-found" };

const VIEWS: Readonly<Record<string, OwnExerciseView>> = {
  squat: SQUAT_VIEW,
  goblet: GOBLET_VIEW,
};

function ExerciseAtAddress({
  views,
}: {
  views: Readonly<Record<string, OwnExerciseView>>;
}) {
  const { exerciseId = "" } = useParams();

  return <OwnExercise view={views[exerciseId] ?? NOT_FOUND} />;
}

function renderAt(exerciseId: string, views = VIEWS) {
  return render(
    <MemoryRouter initialEntries={[ownExercisePath(exerciseId)]}>
      <Routes>
        <Route
          path={`/client/${CLIENT_EXERCISE_ROUTE_SEGMENT}`}
          element={<ExerciseAtAddress views={views} />}
        />
        <Route path={CLIENT_PROGRAM_PATH} element={<h1>Program page</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("her exercise page", () => {
  it("shows Back to program, Exercise over the exercise's name as the h1, and its primary muscles", () => {
    // arrange
    // act
    renderAt("squat");

    // assert
    expect(
      screen.getByRole("link", { name: "Back to program" }),
    ).toHaveAttribute("href", CLIENT_PROGRAM_PATH);
    expect(
      screen.getByRole("heading", { level: 1, name: "Back squat" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Exercise")).toBeInTheDocument();
    expect(screen.getByText("Quadriceps · Glutes")).toBeInTheDocument();
  });

  it("shows the video, or No video for this exercise yet.", () => {
    // arrange
    const { unmount } = renderAt("squat");
    const video = screen.getByLabelText("Back squat video");
    const videoSource = video.getAttribute("src");
    unmount();

    // act
    renderAt("goblet");

    // assert
    expect(videoSource).toBe(VIDEO_PATH);
    expect(
      screen.getByText("No video for this exercise yet."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Goblet squat video")).toBeNull();
  });

  it("shows How to do it and Swaps when there is something in them, each swap leading to its own page", () => {
    // arrange
    const exerciseId = "squat";

    // act
    renderAt(exerciseId);

    // assert
    const howTo = screen.getByRole("region", { name: "How to do it" });
    expect(
      within(howTo).getByText("Brace, then sit between the hips."),
    ).toBeInTheDocument();
    expect(
      within(howTo).getByText("Drive up through the floor."),
    ).toBeInTheDocument();
    const swaps = screen.getByRole("region", { name: "Swaps" });
    expect(
      within(swaps).getByText(
        "If you can't do this one today, do one of these instead.",
      ),
    ).toBeInTheDocument();
    const swapLink = within(swaps).getByRole("link", { name: /Goblet squat/ });
    expect(within(swapLink).getByText("Dumbbells, Bench")).toBeInTheDocument();
    expect(swapLink).toHaveAttribute("href", ownExercisePath("goblet"));
  });

  it("leaves out How to do it and Swaps when there is nothing in them", () => {
    // arrange
    const exerciseId = "goblet";

    // act
    renderAt(exerciseId);

    // assert
    expect(screen.queryByRole("region", { name: "How to do it" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Swaps" })).toBeNull();
  });

  it("says We couldn't find this exercise", () => {
    // arrange
    const exerciseId = "unknown";

    // act
    renderAt(exerciseId);

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Exercise" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("We couldn't find this exercise"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "It may have changed since your program was shared. Your program always has the latest.",
      ),
    ).toBeInTheDocument();
  });

  it("leads from an exercise it couldn't find to her program by Go to your program", async () => {
    // arrange
    const user = userEvent.setup();
    renderAt("unknown");

    // act
    await user.click(screen.getByRole("link", { name: "Go to your program" }));

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Program page" }),
    ).toBeInTheDocument();
  });

  it("moves focus to the heading on arriving at another exercise", async () => {
    // arrange
    const user = userEvent.setup();
    renderAt("squat");
    const swaps = screen.getByRole("region", { name: "Swaps" });

    // act
    await user.click(within(swaps).getByRole("link", { name: /Goblet squat/ }));

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Goblet squat" }),
    ).toHaveFocus();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it("never says archived", () => {
    // arrange
    const archived: OwnExerciseView = {
      ...SQUAT_VIEW,
      exercise: { ...SQUAT, archived: true },
      swaps: [{ ...GOBLET, archived: true }],
    };

    // act
    renderAt("squat", { squat: archived });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Back squat" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Back squat video")).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: "Swaps" })).getByRole("link", {
        name: /Goblet squat/,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/archived/i)).toBeNull();
  });
});
