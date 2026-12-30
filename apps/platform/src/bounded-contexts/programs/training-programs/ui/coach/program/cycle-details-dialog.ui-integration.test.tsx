// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { CycleDetails } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { matchesNarrowerThan } from "~test-support/viewport";

import { CycleDetailsDialog } from "./cycle-details-dialog";

const DESKTOP_WIDTH = 1280;
const TODAY = "2026-12-28";
const FAR_AHEAD_OF_UTC = "Pacific/Auckland";
const DATE_PROBLEM = "Pick the day her last period started.";
const LENGTH_PROBLEM = "Enter whole days from 15 to 90.";

type StartingValues = {
  lastPeriodStart: string | null;
  cycleLengthDays: number | null;
};

const KNOWN: StartingValues = {
  lastPeriodStart: "2026-12-09",
  cycleLengthDays: 28,
};

function Opener({
  onSave,
  ...values
}: StartingValues & { onSave: (details: CycleDetails) => void }) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button onClick={() => setOpen(true)} ref={opener} type="button">
        Open the dialog
      </button>
      <CycleDetailsDialog
        {...values}
        onOpenChange={setOpen}
        onSave={onSave}
        open={open}
        returnFocusTo={opener}
        today={TODAY}
      />
    </>
  );
}

function opener() {
  return screen.getByRole("button", { name: "Open the dialog" });
}

async function openDialog(values: Partial<StartingValues> = {}) {
  const user = userEvent.setup();
  const saved: CycleDetails[] = [];
  render(
    <Opener {...KNOWN} {...values} onSave={(details) => saved.push(details)} />,
  );
  await user.click(opener());
  await screen.findByRole("dialog", { name: "Cycle details" });

  return { user, saved };
}

function dialog() {
  return screen.queryByRole("dialog", { name: "Cycle details" });
}

function dateField() {
  return screen.getByRole("button", { name: "Last period started" });
}

function lengthField() {
  return screen.getByRole("textbox", { name: "Cycle length (days)" });
}

function dayAndPhase() {
  return screen.getByRole("status");
}

function saveButton() {
  return screen.getByRole("button", { name: "Save changes" });
}

beforeAll(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    matches: matchesNarrowerThan(query, DESKTOP_WIDTH),
    media: query,
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      disconnect() {}
      observe() {}
      unobserve() {}
    },
  );
});

afterEach(cleanup);

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the cycle details dialog", () => {
  it("opens with the values in use and today's cycle day and phase", async () => {
    // arrange, act
    await openDialog();

    // assert
    expect(dateField()).toHaveTextContent("9 December 2026");
    expect(lengthField()).toHaveValue("28");
    expect(
      within(dialog()!).getByText("28 December", { exact: true }),
    ).toBeVisible();
    expect(dayAndPhase()).toHaveTextContent(/^Day 20 · Luteal$/);
  });

  it("tells a screen reader that both fields are required", async () => {
    // arrange, act
    await openDialog();

    // assert
    expect(dateField()).toHaveAccessibleDescription("Required");
    expect(lengthField()).toBeRequired();
  });

  it.each([
    { length: "30", reading: "Day 20 · Luteal" },
    { length: "40", reading: "Day 20 · Follicular" },
  ])(
    "reads $reading as the coach types a length of $length",
    async ({ length, reading }) => {
      // arrange
      const { user } = await openDialog();

      // act
      await user.clear(lengthField());
      await user.type(lengthField(), length);

      // assert
      expect(dayAndPhase()).toHaveTextContent(reading);
    },
  );

  it("follows a newly picked day", async () => {
    // arrange
    const { user } = await openDialog();
    await user.click(dateField());

    // act
    await user.click(screen.getByRole("button", { name: /December 27th/ }));

    // assert
    expect(dateField()).toHaveTextContent("27 December 2026");
    expect(dayAndPhase()).toHaveTextContent("Day 2 · Menstrual");
  });

  it("shows the day and phase as not known without a length", async () => {
    // arrange
    const { user } = await openDialog();

    // act
    await user.clear(lengthField());

    // assert
    expect(within(dayAndPhase()).getByText("Not known")).toBeInTheDocument();
    expect(dayAndPhase()).not.toHaveTextContent("Day");
  });
});

describe("saving the cycle details", () => {
  it("reports the corrected pair once and closes, returning focus", async () => {
    // arrange
    const { user, saved } = await openDialog();
    await user.clear(lengthField());

    // act
    await user.type(lengthField(), "30{Enter}");

    // assert
    expect(saved).toEqual([
      { lastPeriodStart: "2026-12-09", cycleLengthDays: 30 },
    ]);
    expect(dialog()).not.toBeInTheDocument();
    expect(opener()).toHaveFocus();
  });

  it("closes without reporting when nothing changed", async () => {
    // arrange
    const { user, saved } = await openDialog();

    // act
    await user.click(saveButton());

    // assert
    expect(saved).toEqual([]);
    expect(dialog()).not.toBeInTheDocument();
  });

  it("asks for a missing date at its field until a day is picked", async () => {
    // arrange
    const { user, saved } = await openDialog({ lastPeriodStart: null });
    await user.click(saveButton());
    const refusedField = dateField();
    expect(refusedField).toHaveFocus();
    expect(refusedField).toBeInvalid();
    expect(refusedField).toHaveAccessibleDescription(
      expect.stringContaining(DATE_PROBLEM),
    );
    await user.click(refusedField);

    // act
    await user.click(screen.getByRole("button", { name: /December 27th/ }));

    // assert
    expect(screen.queryByText(DATE_PROBLEM)).not.toBeInTheDocument();
    expect(dateField()).toBeValid();
    expect(saved).toEqual([]);
  });

  it.each(["", "14", "91", "28.5"])(
    "refuses a length of '%s' at its field until it is valid",
    async (length) => {
      // arrange
      const { user, saved } = await openDialog();
      await user.clear(lengthField());
      if (length) await user.type(lengthField(), length);
      await user.click(saveButton());
      expect(lengthField()).toHaveFocus();
      expect(lengthField()).toBeInvalid();
      expect(lengthField()).toHaveAccessibleDescription(LENGTH_PROBLEM);

      // act
      await user.clear(lengthField());
      await user.type(lengthField(), "30");

      // assert
      expect(screen.queryByText(LENGTH_PROBLEM)).not.toBeInTheDocument();
      expect(lengthField()).toBeValid();
      expect(saved).toEqual([]);
    },
  );

  it("shows both problems and focuses the first", async () => {
    // arrange
    const { user, saved } = await openDialog({
      lastPeriodStart: null,
      cycleLengthDays: null,
    });

    // act
    await user.click(saveButton());

    // assert
    expect(screen.getByText(DATE_PROBLEM)).toBeVisible();
    expect(screen.getByText(LENGTH_PROBLEM)).toBeVisible();
    expect(dateField()).toHaveFocus();
    expect(saved).toEqual([]);
  });

  it("accepts a saved start older than the picker offers", async () => {
    // arrange
    const { user, saved } = await openDialog({ lastPeriodStart: "2025-10-01" });
    expect(dateField()).toHaveTextContent("1 October 2025");
    await user.clear(lengthField());
    await user.type(lengthField(), "30");

    // act
    await user.click(saveButton());

    // assert
    expect(saved).toEqual([
      { lastPeriodStart: "2025-10-01", cycleLengthDays: 30 },
    ]);
  });
});

describe("leaving the cycle details", () => {
  it.each(["Cancel", "Close", "Escape"])(
    "changes nothing on %s and reopens with the original values",
    async (exit) => {
      // arrange
      const { user, saved } = await openDialog();
      await user.clear(lengthField());
      await user.type(lengthField(), "40");

      // act
      if (exit === "Escape") {
        await user.keyboard("{Escape}");
      } else {
        await user.click(screen.getByRole("button", { name: exit }));
      }

      // assert
      expect(dialog()).not.toBeInTheDocument();
      expect(saved).toEqual([]);
      await user.click(opener());
      expect(lengthField()).toHaveValue("28");
    },
  );
});

describe("the days the picker offers", () => {
  it.each([
    {
      limit: "up to today",
      start: "2026-12-09",
      offered: /December 28th, 2026/,
      refused: /December 29th, 2026/,
    },
    {
      limit: "from a year before today",
      start: "2025-12-30",
      offered: /December 28th, 2025/,
      refused: /December 27th, 2025/,
    },
  ])("are those $limit", async ({ start, offered, refused }) => {
    // arrange
    const { user } = await openDialog({ lastPeriodStart: start });

    // act
    await user.click(dateField());

    // assert
    expect(screen.getByRole("button", { name: offered })).toBeEnabled();
    expect(screen.getByRole("button", { name: refused })).toBeDisabled();
  });

  it("are the same for a coach far ahead of UTC", async () => {
    // arrange
    vi.stubEnv("TZ", FAR_AHEAD_OF_UTC);
    const { user } = await openDialog({ lastPeriodStart: "2026-12-09" });

    // act
    await user.click(dateField());

    // assert
    expect(
      screen.getByRole("button", { name: /December 9th, 2026, selected/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /December 28th, 2026/ }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /December 29th, 2026/ }),
    ).toBeDisabled();
  });

  it("open on today's month while no day is chosen", async () => {
    // arrange
    const { user } = await openDialog({ lastPeriodStart: null });

    // act
    await user.click(dateField());

    // assert
    expect(
      screen.getByRole("grid", { name: /December 2026/ }),
    ).toBeInTheDocument();
  });
});

describe("the field focused on opening", () => {
  it.each([
    { missing: "nothing", values: {}, focused: dateField },
    {
      missing: "the start",
      values: { lastPeriodStart: null },
      focused: dateField,
    },
    {
      missing: "the length",
      values: { cycleLengthDays: null },
      focused: lengthField,
    },
    {
      missing: "both",
      values: { lastPeriodStart: null, cycleLengthDays: null },
      focused: dateField,
    },
  ])(
    "is the first empty one with $missing missing",
    async ({ values, focused }) => {
      // arrange, act
      await openDialog(values);

      // assert
      expect(focused()).toHaveFocus();
    },
  );
});
