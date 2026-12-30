// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { useRef, useState } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { ConfirmDialog } from "../overlays/confirm-dialog";
import { ResponsiveSheetDialog } from "./responsive-sheet-dialog";
import { SheetDialogHeader } from "./sheet-dialog-parts";
import { matchesNarrowerThan } from "~test-support/viewport";

const PHONE_WIDTH = 390;
const DESKTOP_WIDTH = 1280;

type ViewportListener = () => void;

const viewport = {
  listeners: new Set<ViewportListener>(),
  width: DESKTOP_WIDTH,
};

function viewportIs(width: number) {
  viewport.width = width;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      addEventListener: (_type: string, listener: ViewportListener) =>
        viewport.listeners.add(listener),
      get matches() {
        return matchesNarrowerThan(query, viewport.width);
      },
      media: query,
      removeEventListener: (_type: string, listener: ViewportListener) =>
        viewport.listeners.delete(listener),
    }),
  });
}

function resizeViewportTo(width: number) {
  act(() => {
    viewport.width = width;
    viewport.listeners.forEach((listener) => listener());
  });
}

afterEach(() => {
  cleanup();
  viewport.listeners.clear();
  Reflect.deleteProperty(window, "matchMedia");
});

function AddMeasurements() {
  const [open, setOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="always">
      <button onClick={() => setOpen(true)} type="button">
        Add
      </button>
      <ResponsiveSheetDialog
        description="Same time of day, same tape, same spots."
        onOpenChange={setOpen}
        open={open}
        title="Add measurements"
      >
        <label>
          Weight
          <input type="text" />
        </label>
      </ResponsiveSheetDialog>
    </MotionConfig>
  );
}

function RequestCheckIn() {
  const [open, setOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  return (
    <MotionConfig reducedMotion="always">
      <button onClick={() => setOpen(true)} type="button">
        Request
      </button>
      <ResponsiveSheetDialog
        initialFocus={heading}
        onOpenChange={setOpen}
        open={open}
        title="Request a check-in"
        width="fit"
      >
        <h3 ref={heading} tabIndex={-1}>
          Request a check-in
        </h3>
        <button type="button">Select a date</button>
      </ResponsiveSheetDialog>
    </MotionConfig>
  );
}

function SetUpThenManage() {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const panelAction = useRef<HTMLButtonElement>(null);

  return (
    <MotionConfig reducedMotion="always">
      {saved ? (
        <button ref={panelAction} type="button">
          Manage
        </button>
      ) : (
        <button onClick={() => setOpen(true)} ref={panelAction} type="button">
          Set up
        </button>
      )}
      <ResponsiveSheetDialog
        onOpenChange={setOpen}
        open={open}
        returnFocusTo={panelAction}
        title="Set up"
      >
        <button
          onClick={() => {
            setSaved(true);
            setOpen(false);
          }}
          type="button"
        >
          Save
        </button>
      </ResponsiveSheetDialog>
    </MotionConfig>
  );
}

function renderLockedOnViewport(width: number) {
  viewportIs(width);
  const closeRequests: boolean[] = [];
  render(
    <MotionConfig reducedMotion="always">
      <ResponsiveSheetDialog
        dismissal="locked"
        onOpenChange={(open) => closeRequests.push(open)}
        open
        title="Add resource"
      >
        <p>Uploading</p>
      </ResponsiveSheetDialog>
    </MotionConfig>,
  );

  return { closeRequests, user: userEvent.setup() };
}

async function openOnViewport(width: number) {
  viewportIs(width);
  const user = userEvent.setup();
  render(<AddMeasurements />);

  await user.click(screen.getByRole("button", { name: "Add" }));

  return {
    surface: await screen.findByRole("dialog", { name: "Add measurements" }),
    user,
  };
}

describe("ResponsiveSheetDialog", () => {
  it("opens as a centred dialog named and described by its visually hidden title and description on a wide screen", async () => {
    // arrange, act
    const { surface } = await openOnViewport(DESKTOP_WIDTH);

    // assert
    expect(surface).toHaveAccessibleDescription(
      "Same time of day, same tape, same spots.",
    );
    expect(surface).toHaveClass("flex", "flex-col", "sm:max-w-2xl");
    expect(screen.getByText("Add measurements")).toHaveClass("sr-only");
    expect(screen.getByRole("textbox", { name: "Weight" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("opens as a bottom sheet named and described the same way on a phone", async () => {
    // arrange, act
    const { surface } = await openOnViewport(PHONE_WIDTH);

    // assert
    expect(surface).toHaveAccessibleDescription(
      "Same time of day, same tape, same spots.",
    );
    expect(surface).toHaveClass("rounded-t-panel");
    expect(screen.getByText("Add measurements")).toHaveClass("sr-only");
    expect(screen.getByRole("textbox", { name: "Weight" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });

  it("closes on Escape and hands focus back to its opener on a wide screen", async () => {
    // arrange
    const { user } = await openOnViewport(DESKTOP_WIDTH);

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
  });

  it("closes on Escape and hands focus back to its opener on a phone", async () => {
    // arrange
    const { user } = await openOnViewport(PHONE_WIDTH);

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Add" })).toHaveFocus();
  });

  it("becomes a bottom sheet when the screen narrows to a phone", async () => {
    // arrange
    await openOnViewport(DESKTOP_WIDTH);

    // act
    resizeViewportTo(PHONE_WIDTH);

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Add measurements" }),
    ).toHaveClass("rounded-t-panel");
  });

  it.each([
    ["a wide screen", DESKTOP_WIDTH],
    ["a phone", PHONE_WIDTH],
  ])(
    "stays open on Escape and outside presses and offers no close control while dismissal is locked on %s",
    async (_viewport, width) => {
      // arrange
      const { closeRequests, user } = renderLockedOnViewport(width);
      const surface = screen.getByRole("dialog", { name: "Add resource" });

      // act
      await user.keyboard("{Escape}");
      fireEvent.pointerDown(document.body);

      // assert
      expect(closeRequests).toEqual([]);
      expect(surface).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Close" }),
      ).not.toBeInTheDocument();
    },
  );

  it("renders its opener on the server without reading the screen", () => {
    // arrange
    Reflect.deleteProperty(window, "matchMedia");

    // act
    const html = renderToString(<AddMeasurements />);

    // assert
    expect(html).toContain("Add");
  });

  it.each([
    ["a wide screen", DESKTOP_WIDTH],
    ["a phone", PHONE_WIDTH],
  ])(
    "opens with focus on the element the caller names on %s",
    async (_viewport, width) => {
      // arrange
      viewportIs(width);
      const user = userEvent.setup();
      render(<RequestCheckIn />);

      // act
      await user.click(screen.getByRole("button", { name: "Request" }));

      // assert
      await screen.findByRole("dialog", { name: "Request a check-in" });
      expect(
        screen.getByRole("heading", { level: 3, name: "Request a check-in" }),
      ).toHaveFocus();
    },
  );

  it("fits its content's width on a wide screen when the caller asks for it", async () => {
    // arrange
    viewportIs(DESKTOP_WIDTH);
    const user = userEvent.setup();
    render(<RequestCheckIn />);

    // act
    await user.click(screen.getByRole("button", { name: "Request" }));

    // assert
    expect(
      await screen.findByRole("dialog", { name: "Request a check-in" }),
    ).toHaveClass("sm:max-w-2xl", "sm:w-fit");
  });

  it.each([
    { screenWidth: "a wide screen", width: DESKTOP_WIDTH },
    { screenWidth: "a phone", width: PHONE_WIDTH },
  ])(
    "hands focus to the caller's element once its opener is gone, on $screenWidth",
    async ({ width }) => {
      // arrange
      viewportIs(width);
      const user = userEvent.setup();
      render(<SetUpThenManage />);
      await user.click(screen.getByRole("button", { name: "Set up" }));
      const dialog = await screen.findByRole("dialog", { name: "Set up" });

      // act
      await user.click(within(dialog).getByRole("button", { name: "Save" }));

      // assert
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
      expect(screen.getByRole("button", { name: "Manage" })).toHaveFocus();
    },
  );
});

function ManageGroups() {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <MotionConfig reducedMotion="always">
      <button onClick={() => setOpen(true)} type="button">
        Groups
      </button>
      <ResponsiveSheetDialog
        desktopPlacement="drawer"
        onOpenChange={setOpen}
        open={open}
        title="Groups"
      >
        <button onClick={() => setConfirming(true)} type="button">
          Delete
        </button>
        <ConfirmDialog
          confirmLabel="Delete group"
          onConfirm={() => {}}
          onOpenChange={setConfirming}
          open={confirming}
          title="Delete the group?"
        />
      </ResponsiveSheetDialog>
    </MotionConfig>
  );
}

async function openGroupsOnViewport(width: number) {
  viewportIs(width);
  const user = userEvent.setup();
  render(<ManageGroups />);

  await user.click(screen.getByRole("button", { name: "Groups" }));

  return {
    surface: await screen.findByRole("dialog", { name: "Groups" }),
    user,
  };
}

describe("ResponsiveSheetDialog placed as a drawer", () => {
  it("fills the right edge of a wide screen and closes from its own control, handing focus back", async () => {
    // arrange
    const { surface, user } = await openGroupsOnViewport(DESKTOP_WIDTH);
    expect(surface).toHaveClass("inset-y-0", "right-0", "h-dvh");
    expect(surface).not.toHaveClass("max-h-[85vh]");

    // act
    await user.click(within(surface).getByRole("button", { name: "Close" }));

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Groups" })).toHaveFocus();
  });

  it("stays a bottom sheet on a phone", async () => {
    // arrange, act
    const { surface } = await openGroupsOnViewport(PHONE_WIDTH);

    // assert
    expect(surface).toHaveClass("rounded-t-panel");
    expect(surface).not.toHaveClass("right-0");
  });

  it("shows a confirmation above itself", async () => {
    // arrange
    const { surface, user } = await openGroupsOnViewport(DESKTOP_WIDTH);

    // act
    await user.click(within(surface).getByRole("button", { name: "Delete" }));

    // assert
    const confirmation = await screen.findByRole("dialog", {
      name: "Delete the group?",
    });
    expect(surface).toHaveClass("z-50");
    expect(confirmation).toHaveClass("z-50");
    expect(
      surface.compareDocumentPosition(confirmation) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

function ScheduleCheckIn({ description }: { description?: string }) {
  return (
    <MotionConfig reducedMotion="always">
      <ResponsiveSheetDialog
        description="Pick a time"
        onOpenChange={() => {}}
        open
        title="Schedule a check-in"
      >
        <SheetDialogHeader
          description={description}
          title="Schedule a check-in"
        />
      </ResponsiveSheetDialog>
    </MotionConfig>
  );
}

describe("ResponsiveSheetDialog with its own answer to Escape", () => {
  it.each([
    ["a wide screen", DESKTOP_WIDTH],
    ["a phone", PHONE_WIDTH],
  ])(
    "stays open when the caller holds Escape on %s",
    async (_viewport, width) => {
      // arrange
      viewportIs(width);
      const closeRequests: boolean[] = [];
      const user = userEvent.setup();
      render(
        <MotionConfig reducedMotion="always">
          <ResponsiveSheetDialog
            onEscapeKeyDown={(event) => event.preventDefault()}
            onOpenChange={(open) => closeRequests.push(open)}
            open
            title="Groups"
          >
            <p>Delete the group?</p>
          </ResponsiveSheetDialog>
        </MotionConfig>,
      );

      // act
      await user.keyboard("{Escape}");

      // assert
      expect(closeRequests).toEqual([]);
    },
  );
});

describe("ResponsiveSheetDialog with a shown header", () => {
  it.each([
    ["a wide screen", DESKTOP_WIDTH],
    ["a phone", PHONE_WIDTH],
  ])(
    "is named and described once, by its visible title and description, on %s",
    async (_viewport, width) => {
      // arrange
      viewportIs(width);

      // act
      render(<ScheduleCheckIn description="Pick a time" />);

      // assert
      const dialog = await screen.findByRole("dialog", {
        name: "Schedule a check-in",
      });
      expect(dialog).toHaveAccessibleDescription("Pick a time");
      expect(screen.getAllByRole("heading")).toEqual([
        screen.getByRole("heading", { level: 2, name: "Schedule a check-in" }),
      ]);
      expect(screen.getAllByText("Pick a time")).toHaveLength(1);
    },
  );

  it.each([
    ["a wide screen", DESKTOP_WIDTH],
    ["a phone", PHONE_WIDTH],
  ])(
    "is left undescribed when its header has no description on %s",
    async (_viewport, width) => {
      // arrange
      viewportIs(width);

      // act
      render(<ScheduleCheckIn />);

      // assert
      expect(
        await screen.findByRole("dialog", { name: "Schedule a check-in" }),
      ).not.toHaveAttribute("aria-describedby");
    },
  );
});

type MediaSheetOptions = {
  dismissal?: "allowed" | "locked";
  sheetClose?: "none" | "shown";
  width?: "full" | "media" | "form";
};

function renderMediaSheet(
  viewportWidth: number,
  { dismissal, sheetClose, width }: MediaSheetOptions,
) {
  viewportIs(viewportWidth);
  render(
    <MotionConfig reducedMotion="always">
      <ResponsiveSheetDialog
        dismissal={dismissal}
        onOpenChange={() => {}}
        open
        sheetClose={sheetClose}
        title="Pick exercise"
        width={width}
      >
        <SheetDialogHeader title="Pick exercise" />
        <p>Library</p>
      </ResponsiveSheetDialog>
    </MotionConfig>,
  );
}

describe("ResponsiveSheetDialog media width", () => {
  it("widens the dialog for media on a wide screen", async () => {
    // arrange
    // act
    renderMediaSheet(DESKTOP_WIDTH, { width: "media" });

    // assert
    const surface = await screen.findByRole("dialog", {
      name: "Pick exercise",
    });
    expect(surface).toHaveClass("sm:max-w-4xl");
    expect(surface).not.toHaveClass("sm:max-w-2xl");
  });
});

describe("ResponsiveSheetDialog form width", () => {
  it("narrows the dialog for a short form on a wide screen", async () => {
    // arrange
    // act
    renderMediaSheet(DESKTOP_WIDTH, { width: "form" });

    // assert
    const surface = await screen.findByRole("dialog", {
      name: "Pick exercise",
    });
    expect(surface).toHaveClass("sm:max-w-lg");
    expect(surface).not.toHaveClass("sm:max-w-2xl");
  });
});

describe("ResponsiveSheetDialog sheet close", () => {
  it("offers a close button in the header of the phone sheet when asked", async () => {
    // arrange
    // act
    renderMediaSheet(PHONE_WIDTH, { sheetClose: "shown" });

    // assert
    const close = await screen.findByRole("button", { name: "Close" });
    expect(close).toHaveClass("absolute", "top-4", "right-3");
    expect(close.parentElement).toBe(
      screen.getByRole("heading", { name: "Pick exercise" }).parentElement,
    );
  });

  it("leaves the phone sheet without a close button by default", async () => {
    // arrange
    // act
    renderMediaSheet(PHONE_WIDTH, {});

    // assert
    await screen.findByRole("dialog", { name: "Pick exercise" });
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });

  it("offers no close button on the phone sheet while dismissal is locked", async () => {
    // arrange
    // act
    renderMediaSheet(PHONE_WIDTH, { dismissal: "locked", sheetClose: "shown" });

    // assert
    await screen.findByRole("dialog", { name: "Pick exercise" });
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the wide dialog's single frame close button", async () => {
    // arrange
    // act
    renderMediaSheet(DESKTOP_WIDTH, { sheetClose: "shown" });

    // assert
    await screen.findByRole("dialog", { name: "Pick exercise" });
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
  });
});
