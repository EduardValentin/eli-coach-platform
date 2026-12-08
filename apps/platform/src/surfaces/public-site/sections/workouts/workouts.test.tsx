// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { PublicWorkouts } from "./workouts";

afterEach(() => {
  cleanup();
});

const TAGLINE =
  "Your program is tailored to your goal, your level, and the days you can train. You'll learn the fundamentals, move with better posture and more intention, and keep making progress, step by step.";

const WEEK = [
  {
    day: "Mon",
    kind: "Strength",
    line: "Lower body\u00A0· 50\u00A0min",
    note: "50 min lower body, with heavier weights and lower reps.",
  },
  {
    day: "Tue",
    kind: "Rest",
    line: "30\u00A0min walk",
    note: "No training. Aim for 10,000 steps across the day and prioritize sleep.",
  },
  {
    day: "Wed",
    kind: "Recovery",
    line: "Mobility\u00A0· 20\u00A0min",
    note: "20 min of gentle mobility and stretching, at an easy pace.",
  },
  {
    day: "Thu",
    kind: "Strength",
    line: "Upper body\u00A0· 50\u00A0min",
    note: "50 min upper body, with heavier weights and lower reps.",
  },
  {
    day: "Fri",
    kind: "Rest",
    line: "30\u00A0min walk",
    note: "No training. Take an easy walk and get a full night's sleep.",
  },
  {
    day: "Sat",
    kind: "Hypertrophy",
    line: "Full body\u00A0· 50\u00A0min",
    note: "50 min full body, with moderate weights and higher reps.",
  },
  {
    day: "Sun",
    kind: "Recovery",
    line: "Mobility\u00A0· 20\u00A0min",
    note: "20 min of light mobility and stretching, at your own pace.",
  },
] as const;

type WeekEntry = (typeof WEEK)[number];

const [MONDAY, TUESDAY, , , , SATURDAY] = WEEK;

function renderWorkouts() {
  return render(<PublicWorkouts />);
}

function schedule() {
  return screen.getByRole("list", { name: "Weekly workout schedule" });
}

function dayButton(entry: WeekEntry) {
  return within(schedule()).getByRole("button", {
    name: `${entry.day} ${entry.kind} ${entry.line}`,
  });
}

function dayItem(entry: WeekEntry) {
  return dayButton(entry).closest("li") as HTMLElement;
}

describe("PublicWorkouts", () => {
  describe("content", () => {
    it("shows the tailored-program tagline", () => {
      // arrange
      // act
      renderWorkouts();

      // assert
      expect(screen.getByText(TAGLINE)).toBeInTheDocument();
      expect(screen.queryByText("A week of training")).not.toBeInTheDocument();
    });

    it("lists seven days, each one button named by its day, kind and session line", () => {
      // arrange
      // act
      renderWorkouts();

      // assert
      const items = within(schedule()).getAllByRole("listitem");
      expect(items).toHaveLength(WEEK.length);
      items.forEach((item, index) => {
        const { day, kind, line } = WEEK[index] as WeekEntry;
        expect(within(item).getAllByRole("button")).toHaveLength(1);
        expect(within(item).getByRole("button")).toHaveAccessibleName(
          `${day} ${kind} ${line}`,
        );
        expect(item).not.toHaveAttribute("tabindex");
      });
    });

    it("has no button besides the seven day cards", () => {
      // arrange
      // act
      renderWorkouts();

      // assert
      const section = screen.getByRole("region", {
        name: "Workouts that support your body",
      });
      expect(within(section).getAllByRole("button")).toHaveLength(7);
    });

    it("opens no card and shows no note on load", () => {
      // arrange
      // act
      renderWorkouts();

      // assert
      within(schedule())
        .getAllByRole("button")
        .forEach((button) =>
          expect(button).toHaveAttribute("aria-expanded", "false"),
        );
      WEEK.forEach(({ note }) =>
        expect(screen.queryByText(note)).not.toBeInTheDocument(),
      );
    });

    it.each(WEEK)("gives $day the note of criterion 19a", async (entry) => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();

      // act
      await user.click(dayButton(entry));

      // assert
      expect(within(dayItem(entry)).getByText(entry.note)).toBeInTheDocument();
    });
  });

  describe("opening a card", () => {
    it("expands Monday and announces its note in a polite region beside the button", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      const addressBefore = window.location.href;

      // act
      await user.click(dayButton(MONDAY));

      // assert
      const button = dayButton(MONDAY);
      expect(button).toHaveAttribute("aria-expanded", "true");
      const note = within(dayItem(MONDAY)).getByText(MONDAY.note);
      const region = note.closest('[aria-live="polite"]') as HTMLElement;
      expect(region).toBeInTheDocument();
      expect(button).not.toContainElement(region);
      expect(region).toHaveTextContent(`Mon, Strength. ${MONDAY.note}`);
      expect(window.location.href).toBe(addressBefore);
    });

    it.each(["{Enter}", " "])("opens the focused card on %s", async (key) => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      dayButton(MONDAY).focus();

      // act
      await user.keyboard(key);

      // assert
      expect(dayButton(MONDAY)).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText(MONDAY.note)).toBeInTheDocument();
    });

    it("replaces the open note when another card is pressed", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      await user.click(dayButton(MONDAY));

      // act
      await user.click(dayButton(SATURDAY));

      // assert
      expect(screen.getByText(SATURDAY.note)).toBeInTheDocument();
      expect(screen.queryByText(MONDAY.note)).not.toBeInTheDocument();
      const expanded = within(schedule())
        .getAllByRole("button")
        .filter((button) => button.getAttribute("aria-expanded") === "true");
      expect(expanded).toEqual([dayButton(SATURDAY)]);
    });
  });

  describe("closing a card", () => {
    it("closes the open card when it is pressed again and keeps focus on it", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      await user.click(dayButton(MONDAY));

      // act
      await user.click(dayButton(MONDAY));

      // assert
      expect(dayButton(MONDAY)).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText(MONDAY.note)).not.toBeInTheDocument();
      expect(dayButton(MONDAY)).toHaveFocus();
    });

    it("closes the open card on Escape and keeps focus on it", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      await user.click(dayButton(MONDAY));

      // act
      await user.keyboard("{Escape}");

      // assert
      expect(dayButton(MONDAY)).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByText(MONDAY.note)).not.toBeInTheDocument();
      expect(dayButton(MONDAY)).toHaveFocus();
    });

    it("moves focus back to the open card when Escape is pressed on another card", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      await user.click(dayButton(MONDAY));
      dayButton(TUESDAY).focus();

      // act
      await user.keyboard("{Escape}");

      // assert
      expect(screen.queryByText(MONDAY.note)).not.toBeInTheDocument();
      expect(dayButton(MONDAY)).toHaveAttribute("aria-expanded", "false");
      expect(dayButton(MONDAY)).toHaveFocus();
    });

    it("leaves the card open when Escape is pressed outside the row", async () => {
      // arrange
      const user = userEvent.setup();
      renderWorkouts();
      await user.click(dayButton(MONDAY));
      (document.activeElement as HTMLElement).blur();

      // act
      await user.keyboard("{Escape}");

      // assert
      expect(dayButton(MONDAY)).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText(MONDAY.note)).toBeInTheDocument();
    });
  });
});
