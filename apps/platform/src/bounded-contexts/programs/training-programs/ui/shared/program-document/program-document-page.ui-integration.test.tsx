// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { FileX } from "lucide-react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { exampleDocumentPlan } from "~test-support/published-program-page";
import { viewerIsIn } from "~test-support/program-reader";

import { documentReadingOf } from "./document-reading";
import type { ExerciseHrefOf } from "./exercise-links";
import { PRINT_START_WAIT_MS } from "./print-request";
import {
  ProgramDocumentPage,
  ProgramDocumentUnavailable,
} from "./program-document-page";

const TIME_ZONE = "Europe/Bucharest";
const PRINT_NOTICE =
  "The print dialog didn’t open. Copy the link and open it in Safari to print. Safari may ask you to sign in.";
const PHONE_LOG_HINT =
  "Your log prints with the PDF: each training day gets a page with a pink column. Fill it in by hand and photograph it for your check-in form.";
const COPIED_MS = 4000;
const PRINT_NAME = "Print or save as PDF";

const exerciseHref: ExerciseHrefOf = (exercise) =>
  `https://app.example/client/exercises/${exercise.id}`;

function renderInRouter(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

function renderPage() {
  viewerIsIn(TIME_ZONE);
  const { plan, reading } = exampleDocumentPlan();
  const documentReading = documentReadingOf({
    plan,
    reading,
    changeNote: "",
    clientName: "Ana Pop",
    clientFirstName: "Ana",
  });

  return renderInRouter(
    <ProgramDocumentPage
      backLabel="Program"
      backTo="/client/program"
      exerciseHrefOf={exerciseHref}
      reading={documentReading}
    />,
  );
}

function installedIosApp() {
  Object.defineProperty(navigator, "standalone", {
    value: true,
    configurable: true,
  });
}

function printOpens() {
  return vi.spyOn(window, "print").mockImplementation(() => {
    window.dispatchEvent(new Event("beforeprint"));
  });
}

function printDoesNothing() {
  return vi.spyOn(window, "print").mockImplementation(() => {});
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
}

function press(name: string) {
  const button = screen.getByRole("button", { name });
  button.focus();
  fireEvent.click(button);
}

async function waitForPrintToStart() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(PRINT_START_WAIT_MS);
  });
}

async function pressPrint() {
  press(PRINT_NAME);
  await waitForPrintToStart();
}

async function pressCopyLink() {
  await act(async () => {
    press("Copy link");
  });
}

function pageHeader(): HTMLElement {
  const header = document.querySelector<HTMLElement>(
    "[data-program-page] > header",
  );
  if (!header) throw new Error("page header missing");

  return header;
}

function isPrintHidden(element: HTMLElement): boolean {
  return (
    element.closest('[class~="print:hidden"], [class~="print:hidden!"]') !==
    null
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "standalone");
  Reflect.deleteProperty(navigator, "clipboard");
});

describe("ProgramDocumentPage", () => {
  it("frames the document with a skip link to it, a way back and one action, Print or save as PDF", () => {
    // arrange
    renderPage();

    // act
    const header = pageHeader();

    // assert
    const main = screen.getByRole("main");
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", `#${main.id}`);
    expect(
      within(main).getByRole("article", { name: "Ana Pop program" }),
    ).toBeInTheDocument();
    expect(
      within(header).getByRole("link", { name: "Program" }),
    ).toHaveAttribute("href", "/client/program");
    expect(
      within(header)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([PRINT_NAME]);
  });

  it("prints no form-day marker, note or key in the document of a published version", () => {
    // arrange, act
    const { container } = renderPage();

    // assert
    const printed = screen.getByRole("article", { name: "Ana Pop program" });
    expect(printed).not.toHaveTextContent(/check-in form day/i);
    expect(printed).not.toHaveTextContent(/every two weeks/i);
    expect(container.querySelector(".bg-check-in-marker")).toBeNull();
  });

  it("tells a phone that her log prints with the PDF", () => {
    // arrange
    renderPage();

    // act
    const hint = screen.getByText(PHONE_LOG_HINT);

    // assert
    expect(pageHeader()).toContainElement(hint);
    expect(
      screen
        .getByRole("button", { name: PRINT_NAME })
        .compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the way back, the action, the phone's line, the skip link and the notice out of print", async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(isPrintHidden(screen.getByRole("link", { name: "Program" }))).toBe(
      true,
    );
    expect(
      isPrintHidden(screen.getByRole("button", { name: PRINT_NAME })),
    ).toBe(true);
    expect(isPrintHidden(screen.getByText(PHONE_LOG_HINT))).toBe(true);
    expect(
      isPrintHidden(screen.getByRole("link", { name: "Skip to main content" })),
    ).toBe(true);
    expect(isPrintHidden(screen.getByRole("alert"))).toBe(true);
    expect(isPrintHidden(screen.getByRole("main"))).toBe(false);
  });

  it("says a page that has no document in a panel with one way on, under the same way back", () => {
    // arrange
    const way = {
      to: "/client/program/document",
      label: "Open the current version",
    };

    // act
    renderInRouter(
      <ProgramDocumentUnavailable
        backLabel="Program"
        backTo="/client/program"
        description="This version isn't one of yours."
        icon={FileX}
        title="This version isn't available"
        way={way}
      />,
    );

    // assert
    expect(
      within(pageHeader()).getByRole("link", { name: "Program" }),
    ).toHaveAttribute("href", "/client/program");
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", {
        name: "This version isn't available",
      }),
    ).toBeInTheDocument();
    expect(
      within(main).getByText("This version isn't one of yours."),
    ).toBeInTheDocument();
    expect(within(main).getAllByRole("link")).toHaveLength(1);
    expect(within(main).getByRole("link", { name: way.label })).toHaveAttribute(
      "href",
      way.to,
    );
    expect(screen.queryByRole("button", { name: PRINT_NAME })).toBeNull();
  });
});

describe("ProgramDocumentPage print action", () => {
  it("opens the print dialog and shows no notice in a browser tab", async () => {
    // arrange
    const print = printOpens();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no notice outside the installed iOS app even when no print is reported", async () => {
    // arrange
    printDoesNothing();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the dialog did not open, once, in the app installed on an iPhone or iPad Home Screen", async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    renderPage();

    // act
    press(PRINT_NAME);
    press(PRINT_NAME);
    await waitForPrintToStart();

    // assert
    expect(print).toHaveBeenCalledTimes(1);
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(PRINT_NOTICE);
  });

  it("keeps focus on the print button when the notice appears", async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(screen.getByRole("button", { name: PRINT_NAME })).toHaveFocus();
  });

  it("removes the notice when a later use opens the dialog", async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    renderPage();
    await pressPrint();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });

    // act
    await pressPrint();

    // assert
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("copies the page address, reads Copied for four seconds and announces Link copied", async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    let copiedText = "";
    stubClipboard(async (text) => {
      copiedText = text;
    });
    renderPage();
    await pressPrint();

    // act
    await pressCopyLink();

    // assert
    expect(copiedText).toBe(window.location.href);
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Link copied");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(COPIED_MS);
    });
    expect(
      screen.getByRole("button", { name: "Copy link" }),
    ).toBeInTheDocument();
  });

  it.each(["refuses", "has none"])(
    "shows the address to copy by hand when the browser %s the clipboard",
    async (clipboard) => {
      // arrange
      installedIosApp();
      printDoesNothing();
      if (clipboard === "refuses") {
        stubClipboard(() => Promise.reject(new Error("refused")));
      } else {
        Object.defineProperty(navigator, "clipboard", {
          value: undefined,
          configurable: true,
        });
      }
      renderPage();
      await pressPrint();

      // act
      await pressCopyLink();

      // assert
      expect(
        screen.getByText("Copy this address:", { exact: false }),
      ).toHaveTextContent(`Copy this address: ${window.location.href}`);
      expect(
        screen.getByRole("button", { name: "Copy link" }),
      ).toBeInTheDocument();
    },
  );

  it("goes back to Copy link when a later copy is refused, showing the address to copy by hand", async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();
    await pressCopyLink();
    stubClipboard(() => Promise.reject(new Error("refused")));

    // act
    await act(async () => {
      press("Copied");
    });

    // assert
    expect(
      screen.getByRole("button", { name: "Copy link" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(
      screen.getByText("Copy this address:", { exact: false }),
    ).toHaveTextContent(`Copy this address: ${window.location.href}`);
  });

  it("starts at Copy link when the notice comes back after being copied and removed", async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();
    await pressCopyLink();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });
    await pressPrint();
    print.mockImplementation(() => {});

    // act
    await pressPrint();

    // assert
    expect(
      screen.getByRole("button", { name: "Copy link" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copied" })).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("keeps the Copied announcement outside the alert", async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();

    // act
    await pressCopyLink();

    // assert
    expect(screen.getByRole("alert")).not.toContainElement(
      screen.getByRole("status"),
    );
  });

  it("lets the print button work again after window.print throws", async () => {
    // arrange
    const print = vi.spyOn(window, "print").mockImplementation(() => {
      throw new Error("print failed");
    });
    renderPage();
    await pressPrint();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event("beforeprint"));
    });

    // act
    await pressPrint();

    // assert
    expect(print).toHaveBeenCalledTimes(2);
  });
});
