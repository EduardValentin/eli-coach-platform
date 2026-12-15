// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PromoSignupRow } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";
import { COACH_PROMO_SIGNUPS_PATH } from "~/bounded-contexts/sales/waitlist/public/paths";
import { PROMO_SIGNUPS_PER_PAGE } from "~/bounded-contexts/sales/waitlist/ui/coach/promo-signups/promo-signup-listing";
import { SAMPLE_PROMO_SIGNUPS } from "~test-support/promo-signups";

import CoachPromoSignupsRoute, { shouldRevalidate } from "./promo-signups";

const COACH_TIME_ZONE = "Europe/Bucharest";
const COLUMNS = ["Email", "Promo", "Signed up", "Status"];
const TOTAL = SAMPLE_PROMO_SIGNUPS.length;
const NOT_CONFIRMED_TOTAL = SAMPLE_PROMO_SIGNUPS.filter(
  (signup) => signup.status === "not-confirmed",
).length;
const LAST_PAGE_TOTAL = TOTAL - PROMO_SIGNUPS_PER_PAGE;

beforeEach(() => {
  coachIsIn(COACH_TIME_ZONE);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the coach's promo sign-ups page", () => {
  it("heads the page and counts the sign-ups", async () => {
    // arrange, act
    await renderPromosPage();

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Promo sign-ups" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Everyone who signed up for a promo."),
    ).toBeInTheDocument();
    expect(screen.getByText(`${TOTAL} sign-ups`)).toBeInTheDocument();
  });

  it("lists the first page of sign-ups with the range shown", async () => {
    // arrange, act
    await renderPromosPage();

    // assert
    expect(shownEmails()).toEqual(
      SAMPLE_PROMO_SIGNUPS.slice(0, PROMO_SIGNUPS_PER_PAGE).map(
        (signup) => signup.email,
      ),
    );
    expect(
      screen.getByText(`Showing 1–${PROMO_SIGNUPS_PER_PAGE} of ${TOTAL}`),
    ).toBeInTheDocument();
  });

  it("reads each sign-up as email, promo, date on the coach's calendar and status", async () => {
    // arrange, act
    await renderPromosPage();

    // assert
    const cells = within(bodyRows()[0]).getAllByRole("cell");

    expect(cells[0]).toHaveTextContent("ana.popescu@example.com");
    expect(cells[1]).toHaveTextContent("Launch waitlist");
    expect(cells[2]).toHaveTextContent("Dec 12, 2026");
    expect(cells[3]).toHaveTextContent("Reduced price");
  });

  it("places each cell in its stack area", async () => {
    // arrange, act
    await renderPromosPage();

    // assert
    expect(screen.getByRole("table")).toHaveAttribute(
      "data-layout",
      "stack-below-md",
    );
    expect(
      within(bodyRows()[0])
        .getAllByRole("cell")
        .map((cell) => cell.getAttribute("data-stack-area")),
    ).toEqual(["primary", "meta", "meta", "aside"]);
  });

  it("shows the remaining sign-ups on the second page", async () => {
    // arrange
    const { user } = await renderPromosPage();

    // act
    await user.click(screen.getByRole("link", { name: "Go to page 2" }));

    // assert
    await waitFor(() => {
      expect(shownEmails()).toHaveLength(LAST_PAGE_TOTAL);
    });
    expect(shownEmails().at(-1)).toBe("roxana.vasile@example.com");
  });

  it.each([
    ["999", `Showing ${PROMO_SIGNUPS_PER_PAGE + 1}–${TOTAL} of ${TOTAL}`],
    ["0", `Showing 1–${PROMO_SIGNUPS_PER_PAGE} of ${TOTAL}`],
  ])("clamps an out-of-range page (%s)", async (page, range) => {
    // arrange, act
    await renderPromosPage({ url: `${COACH_PROMO_SIGNUPS_PATH}?page=${page}` });

    // assert
    expect(screen.getByText(range)).toBeInTheDocument();
  });

  it("shows the default listing when the address names an unknown promo, status and page", async () => {
    // arrange, act
    await renderPromosPage({
      url: `${COACH_PROMO_SIGNUPS_PATH}?promo=nope&status=bogus&page=abc`,
    });

    // assert
    expect(screen.getByText(`${TOTAL} sign-ups`)).toBeInTheDocument();
    expect(shownEmails()).toHaveLength(PROMO_SIGNUPS_PER_PAGE);
    expect(screen.getByRole("combobox", { name: "Promo" })).toHaveTextContent(
      /^All promos$/,
    );
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent(
      /^All statuses$/,
    );
  });

  it("keeps only the sign-ups in the chosen status, drops the page and puts the status in the address", async () => {
    // arrange
    const { router, user } = await renderPromosPage({
      url: `${COACH_PROMO_SIGNUPS_PATH}?page=2`,
    });

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => {
      expect(shownEmails()).toHaveLength(NOT_CONFIRMED_TOTAL);
    });
    expect(router.state.location.search).toBe("?status=not-confirmed");
  });

  it("narrows by promo, drops the page and puts the promo in the address", async () => {
    // arrange
    const { router, user } = await renderPromosPage({
      url: `${COACH_PROMO_SIGNUPS_PATH}?page=2`,
    });

    // act
    await user.click(screen.getByRole("combobox", { name: "Promo" }));
    await user.click(
      await screen.findByRole("option", { name: /^Launch waitlist/ }),
    );

    // assert
    await waitFor(() => {
      expect(router.state.location.search).toBe("?promo=all-bundles-launch-1");
    });
    expect(shownEmails()).toHaveLength(PROMO_SIGNUPS_PER_PAGE);
  });

  it("counts each promo and status under the search", async () => {
    // arrange
    const { user } = await renderPromosPage();

    // act
    await user.type(
      screen.getByRole("searchbox", { name: "Search by email" }),
      "ana",
    );

    // assert
    await user.click(screen.getByRole("combobox", { name: "Promo" }));
    expect(
      await screen.findByRole("option", { name: "All promos 4" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Launch waitlist 4" }),
    ).toBeInTheDocument();
  });

  it("keeps both filters at the fixed width", async () => {
    // arrange
    const { user } = await renderPromosPage();

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => {
      expect(shownEmails()).toHaveLength(NOT_CONFIRMED_TOTAL);
    });
    expect(screen.getByRole("combobox", { name: "Promo" })).toHaveClass(
      "sm:w-56",
    );
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveClass(
      "sm:w-56",
    );
  });

  it("finds a sign-up by part of her email and answers without reading the sign-ups again", async () => {
    // arrange
    const { loadSignups, router, user } = await renderPromosRouter();

    // act
    await user.type(
      screen.getByRole("searchbox", { name: "Search by email" }),
      "POPESCU",
    );

    // assert
    await waitFor(() => {
      expect(shownEmails()).toEqual(["ana.popescu@example.com"]);
    });
    expect(router.state.location.search).toBe("?q=POPESCU");
    expect(loadSignups).toHaveBeenCalledTimes(1);
  });

  it("shows no pager when everything fits on one page", async () => {
    // arrange
    const { user } = await renderPromosPage();

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => {
      expect(shownEmails()).toHaveLength(NOT_CONFIRMED_TOTAL);
    });
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Go to page 1" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(`${NOT_CONFIRMED_TOTAL} sign-ups`),
    ).toBeInTheDocument();
  });

  it("names the search that found nobody, keeps the header and clears it", async () => {
    // arrange
    const { router, user } = await renderPromosPage();

    // act
    await user.type(
      screen.getByRole("searchbox", { name: "Search by email" }),
      "zzz",
    );

    // assert
    expect(
      await screen.findByText("No sign-ups match these filters", {
        exact: true,
      }),
    ).toBeInTheDocument();
    expect(columnNames()).toEqual(COLUMNS);
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    await waitFor(() => {
      expect(shownEmails()).toHaveLength(PROMO_SIGNUPS_PER_PAGE);
    });
    expect(router.state.location.search).toBe("");
    expect(screen.getByText(`${TOTAL} sign-ups`)).toBeInTheDocument();
  });

  it("says nobody signed up yet inside the table when there are no sign-ups", async () => {
    // arrange, act
    await renderPromosPage({ signups: [] });

    // assert
    expect(
      screen.getByText("No promo sign-ups yet", { exact: true }),
    ).toBeInTheDocument();
    expect(columnNames()).toEqual(COLUMNS);
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
  });

  it("offers to clear the filters when a search leaves nothing in an empty list", async () => {
    // arrange, act
    await renderPromosPage({
      signups: [],
      url: `${COACH_PROMO_SIGNUPS_PATH}?q=x`,
    });

    // assert
    expect(
      screen.getByText("No sign-ups match these filters", { exact: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear filters" }),
    ).toBeInTheDocument();
  });

  it("says the sign-ups could not be loaded when they are unavailable", async () => {
    // arrange, act
    await renderPromosPage({ signups: null });

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your promo sign-ups could not be loaded. Try again in a moment.",
    );
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Promo sign-ups unavailable",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

function coachIsIn(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

function bodyRows(): HTMLElement[] {
  const [, body] = screen.getAllByRole("rowgroup");

  return within(body).getAllByRole("row");
}

function shownEmails(): string[] {
  return bodyRows().map(
    (row) => within(row).getAllByRole("cell")[0].textContent ?? "",
  );
}

function columnNames(): string[] {
  return screen
    .getAllByRole("columnheader")
    .map((head) => head.textContent ?? "");
}

async function chooseStatus(
  user: ReturnType<typeof userEvent.setup>,
  status: RegExp,
) {
  await user.click(screen.getByRole("combobox", { name: "Status" }));
  await user.click(await screen.findByRole("option", { name: status }));
}

type PromosPageOptions = {
  signups?: readonly PromoSignupRow[] | null;
  url?: string;
};

async function renderPromosRouter(options?: PromosPageOptions) {
  const user = userEvent.setup();
  const roster = {
    signups:
      options?.signups === undefined ? SAMPLE_PROMO_SIGNUPS : options.signups,
  };
  const loadSignups = vi.fn(() => roster);
  const router = createMemoryRouter(
    [
      {
        Component: CoachPromoSignupsRoute,
        loader: loadSignups,
        path: COACH_PROMO_SIGNUPS_PATH,
        shouldRevalidate,
      },
    ],
    { initialEntries: [options?.url ?? COACH_PROMO_SIGNUPS_PATH] },
  );

  render(<RouterProvider router={router} />);
  await waitFor(() => {
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  return { loadSignups, router, user };
}

async function renderPromosPage(options?: PromosPageOptions) {
  const { router, user } = await renderPromosRouter(options);

  return { router, user };
}
