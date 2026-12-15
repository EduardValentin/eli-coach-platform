// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, useParams } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ClientRoster,
  RosterClient,
} from "~/bounded-contexts/clients/clients/public/coach-clients";
import {
  COACH_CLIENTS_PATH,
  coachClientPath,
} from "~/bounded-contexts/clients/clients/public/paths";

import CoachClientsRoute, { shouldRevalidate } from "./clients";

const COACH_TIME_ZONE = "Europe/Bucharest";

function rosterClient(
  fullName: string,
  overrides: Partial<RosterClient> = {},
): RosterClient {
  const [firstName = "", lastName = ""] = fullName.split(" ");

  return {
    bundleMonths: 3,
    clientId: crypto.randomUUID(),
    email: `${firstName.toLowerCase()}@example.com`,
    firstName,
    lastName,
    joinedAt: "2026-09-01T09:00:00.000Z",
    status: "invited",
    needsRefund: false,
    ...overrides,
  };
}

const ANA = rosterClient("Ana Popescu", {
  bundleMonths: 6,
  joinedAt: "2026-09-20T22:30:00.000Z",
  status: "awaiting-review",
});
const BEA = rosterClient("Bea Ionescu", {
  bundleMonths: 1,
  email: "bea@studio.ro",
  joinedAt: "2026-09-10T09:00:00.000Z",
  status: "invited",
});
const CARLA = rosterClient("Carla Marin", {
  bundleMonths: 12,
  joinedAt: "2026-09-15T09:00:00.000Z",
  status: "needs-details",
});
const DANA = rosterClient("Dana Radu", {
  bundleMonths: null,
  joinedAt: "2026-09-01T09:00:00.000Z",
  status: "onboarding",
});

const ROSTER = [BEA, DANA, ANA, CARLA];

beforeEach(() => {
  coachIsIn(COACH_TIME_ZONE);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the coach's clients page", () => {
  it("heads the page and says what it lists", async () => {
    // arrange, act
    await renderClientsPage();

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Clients" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Manage your active roster and past client records."),
    ).toBeInTheDocument();
  });

  it("lists every client, the newest join date first", async () => {
    // arrange, act
    await renderClientsPage();

    // assert
    expect(shownNames()).toEqual([
      "Ana Popescu",
      "Carla Marin",
      "Bea Ionescu",
      "Dana Radu",
    ]);
    expect(
      screen.getByRole("columnheader", { name: "Join date" }),
    ).toHaveAttribute("aria-sort", "descending");
  });

  it("gives each client her email, status, bundle and join date on the coach's calendar", async () => {
    // arrange, act
    await renderClientsPage();

    // assert
    expect(within(bodyRows()[0]).getByText("ana@example.com")).toBeVisible();
    expect(rowCells(0)).toEqual([
      "Awaiting review",
      "6 months",
      "Sep 21, 2026",
      "",
    ]);
    expect(rowCells(3)).toEqual(["Onboarding", "—", "Sep 01, 2026", ""]);
  });

  it("shows a client's picture where she has one and her initials otherwise", async () => {
    // arrange
    const pictureUrl = `/api/client-profile/avatar/${ANA.clientId}`;

    // act
    await renderClientsPage({ avatarUrls: { [ANA.clientId]: pictureUrl } });

    // assert
    const [anaRow, carlaRow] = bodyRows();
    expect(anaRow.querySelector("img")).toHaveAttribute("src", pictureUrl);
    expect(anaRow.querySelector("img")).toHaveAttribute("alt", "");
    expect(carlaRow.querySelector("img")).toBeNull();
    expect(within(carlaRow).getByText("CM")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("offers every status in its group with the number of clients under it", async () => {
    // arrange
    const user = await renderClientsPage();

    // act
    await user.click(screen.getByRole("combobox", { name: "Status" }));

    // assert
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual([
      "All statuses 4",
      "Invited 1",
      "Onboarding 1",
      "Awaiting review 1",
      "In review 0",
      "Needs details 1",
      "Approved 0",
      "Active 0",
      "Cancelled 0",
      "Inactive 0",
    ]);
    expect(
      within(screen.getByRole("group", { name: "Inactive" }))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Cancelled 0", "Inactive 0"]);
    expect(
      screen.getByRole("group", { name: "Onboarding" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Active" })).toBeInTheDocument();
  });

  it("keeps only the clients in the chosen status and puts it in the address", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await user.click(screen.getByRole("combobox", { name: "Status" }));

    // act
    await user.click(screen.getByRole("option", { name: "Needs details 1" }));

    // assert
    expect(shownNames()).toEqual(["Carla Marin"]);
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveTextContent(
      /^Needs details$/,
    );
    expect(router.state.location.search).toBe("?status=needs-details");
  });

  it("finds a client by name or email, whatever the case, and counts only what the search finds", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();

    // act
    await user.type(
      screen.getByRole("searchbox", { name: "Search by name or email" }),
      "STUDIO",
    );

    // assert
    expect(shownNames()).toEqual(["Bea Ionescu"]);
    expect(router.state.location.search).toBe("?q=STUDIO");
    await user.click(screen.getByRole("combobox", { name: "Status" }));
    expect(
      screen.getByRole("option", { name: "All statuses 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Invited 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Awaiting review 0" }),
    ).toBeInTheDocument();
  });

  it("sorts by a column, flips it on a second press and returns to the newest first", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    const nameSort = () =>
      within(screen.getByRole("columnheader", { name: "Client" })).getByRole(
        "button",
      );

    // act
    await user.click(nameSort());

    // assert
    expect(shownNames()).toEqual([
      "Ana Popescu",
      "Bea Ionescu",
      "Carla Marin",
      "Dana Radu",
    ]);
    expect(router.state.location.search).toBe("?sort=name");

    // act
    await user.click(nameSort());

    // assert
    expect(shownNames()).toEqual([
      "Dana Radu",
      "Carla Marin",
      "Bea Ionescu",
      "Ana Popescu",
    ]);
    expect(
      screen.getByRole("columnheader", { name: "Client" }),
    ).toHaveAttribute("aria-sort", "descending");
    expect(router.state.location.search).toBe("?sort=name&dir=desc");

    // act
    await user.click(
      within(screen.getByRole("columnheader", { name: "Join date" })).getByRole(
        "button",
      ),
    );

    // assert
    expect(router.state.location.search).toBe("");
    expect(shownNames()[0]).toBe("Ana Popescu");
  });

  it("sorts by status in the vocabulary's order and by bundle length with no bundle last", async () => {
    // arrange
    const user = await renderClientsPage();

    // act
    await user.click(
      within(screen.getByRole("columnheader", { name: "Status" })).getByRole(
        "button",
      ),
    );

    // assert
    expect(shownNames()).toEqual([
      "Bea Ionescu",
      "Dana Radu",
      "Ana Popescu",
      "Carla Marin",
    ]);

    // act
    await user.click(
      within(
        screen.getByRole("columnheader", { name: "Bundle / Plan" }),
      ).getByRole("button"),
    );

    // assert
    expect(shownNames()).toEqual([
      "Bea Ionescu",
      "Ana Popescu",
      "Carla Marin",
      "Dana Radu",
    ]);
  });

  it("answers filters and sorting in the browser without reading the roster again", async () => {
    // arrange
    const { loadRoster, user } = await renderClientsRouter();

    // act
    await user.type(
      screen.getByRole("searchbox", { name: "Search by name or email" }),
      "ana",
    );
    await user.click(
      within(screen.getByRole("columnheader", { name: "Client" })).getByRole(
        "button",
      ),
    );

    // assert
    expect(loadRoster).toHaveBeenCalledTimes(1);
  });

  it("offers to review her onboarding while her answers await the coach and her details otherwise", async () => {
    // arrange, act
    await renderClientsPage();

    // assert
    expect(
      screen.getByRole("link", { name: "Review onboarding for Ana Popescu" }),
    ).toHaveAttribute("href", coachClientPath(ANA.clientId));
    expect(
      screen.getByRole("link", { name: "Review onboarding for Carla Marin" }),
    ).toHaveAttribute("href", coachClientPath(CARLA.clientId));
    expect(
      screen.getByRole("link", { name: "View details for Bea Ionescu" }),
    ).toHaveAttribute("href", coachClientPath(BEA.clientId));
    expect(
      screen.getByRole("link", { name: "View details for Dana Radu" }),
    ).toHaveAttribute("href", coachClientPath(DANA.clientId));
  });

  it("flags a client still owed a refund beside her status and no one else", async () => {
    // arrange
    const ella = rosterClient("Ella Dobre", {
      status: "inactive",
      needsRefund: true,
    });
    const flora = rosterClient("Flora Stan", { status: "cancelled" });
    const gina = rosterClient("Gina Pop", { status: "inactive" });

    // act
    await renderClientsPage({ clients: [ella, flora, gina] });

    // assert
    expect(statusCellOf("Ella Dobre")).toHaveTextContent(
      /^InactiveNeeds refund$/,
    );
    expect(statusCellOf("Flora Stan")).toHaveTextContent(/^Cancelled$/);
    expect(statusCellOf("Gina Pop")).toHaveTextContent(/^Inactive$/);
    expect(screen.getAllByText("Needs refund")).toHaveLength(1);
  });

  it("offers her details, never a review, once her coaching is cancelled or ended", async () => {
    // arrange
    const flora = rosterClient("Flora Stan", { status: "cancelled" });
    const gina = rosterClient("Gina Pop", {
      status: "inactive",
      needsRefund: true,
    });

    // act
    await renderClientsPage({ clients: [flora, gina] });

    // assert
    expect(
      screen.getByRole("link", { name: "View details for Flora Stan" }),
    ).toHaveAttribute("href", coachClientPath(flora.clientId));
    expect(
      screen.getByRole("link", { name: "View details for Gina Pop" }),
    ).toHaveAttribute("href", coachClientPath(gina.clientId));
  });

  it("opens a client's page from anywhere on her row", async () => {
    // arrange
    const user = await renderClientsPage();

    // act
    await user.click(screen.getByText("bea@studio.ro"));

    // assert
    expect(
      await screen.findByRole("heading", { name: `Client ${BEA.clientId}` }),
    ).toBeInTheDocument();
  });

  it("says no client has paid yet when the roster is empty", async () => {
    // arrange, act
    await renderClientsPage({ clients: [] });

    // assert
    expect(screen.getByText("No clients yet")).toBeInTheDocument();
    expect(
      screen.getByText("Clients appear here once they pay for a bundle."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Clear filters" }),
    ).not.toBeInTheDocument();
  });

  it("names the status and the search that found nobody and clears both", async () => {
    // arrange
    const { router, user } = await renderClientsRouter({
      url: `${COACH_CLIENTS_PATH}?status=approved&q=ana&sort=name`,
    });

    // assert
    expect(screen.getByText("No clients found")).toBeInTheDocument();
    expect(
      screen.getByText("No clients match the Approved status and your search."),
    ).toBeInTheDocument();

    // act
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    expect(shownNames()).toEqual([
      "Ana Popescu",
      "Bea Ionescu",
      "Carla Marin",
      "Dana Radu",
    ]);
    expect(router.state.location.search).toBe("?sort=name");
  });

  it("says the clients could not be loaded when the roster is unavailable", async () => {
    // arrange, act
    await renderClientsPage({ clients: null });

    // assert
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your clients could not be loaded. Try again in a moment.",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Clients unavailable" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

describe("the roster search box", () => {
  it("keeps every character she types while the address is still loading and ends with the whole term in the address", async () => {
    // arrange
    const coachLayout = coachLayoutHeldAfterFirstLoad();
    const { router, user } = await renderClientsRouter({
      coachLayoutLoader: coachLayout.loader,
    });

    // act
    await user.type(searchBox(), "studio");
    await coachLayout.releaseInOrder();

    // assert
    expect(searchBox()).toHaveValue("studio");
    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=studio");
    });
    expect(shownNames()).toEqual(["Bea Ionescu"]);
  });

  it("shows the search the address names when the roster opens", async () => {
    // arrange, act
    await renderClientsRouter({ url: `${COACH_CLIENTS_PATH}?q=ana` });

    // assert
    expect(searchBox()).toHaveValue("ana");
  });

  it("empties when she clears the filters after a search that finds nobody", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await user.type(searchBox(), "zzz");

    // act
    await user.click(
      await screen.findByRole("button", { name: "Clear filters" }),
    );

    // assert
    await waitFor(() => {
      expect(router.state.location.search).toBe("");
    });
    expect(searchBox()).toHaveValue("");
  });

  it("keeps her search in the box and the address when she sorts", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await user.type(searchBox(), "ana");

    // act
    await user.click(
      within(screen.getByRole("columnheader", { name: "Client" })).getByRole(
        "button",
      ),
    );

    // assert
    await waitFor(() => {
      expect(router.state.location.search).toBe("?q=ana&sort=name");
    });
    expect(searchBox()).toHaveValue("ana");
  });

  it("keeps her search in the box and the address when she picks a status", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await user.type(searchBox(), "ana");
    await user.click(screen.getByRole("combobox", { name: "Status" }));

    // act
    await user.click(screen.getByRole("option", { name: "Awaiting review 1" }));

    // assert
    await waitFor(() => {
      expect(router.state.location.search).toBe(
        "?q=ana&status=awaiting-review",
      );
    });
    expect(searchBox()).toHaveValue("ana");
  });

  it("shows her search again when she comes back from a client's page with Back", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await user.type(searchBox(), "ana");
    await user.click(screen.getByText("ana@example.com"));
    await screen.findByRole("heading", { name: `Client ${ANA.clientId}` });

    // act
    await act(async () => {
      await router.navigate(-1);
    });

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Clients" }),
    ).toBeVisible();
    expect(searchBox()).toHaveValue("ana");
  });

  it("shows the search of the entry she moves Forward to", async () => {
    // arrange
    const { router, user } = await renderClientsRouter();
    await act(async () => {
      await router.navigate(`${COACH_CLIENTS_PATH}?q=bea`);
    });
    await act(async () => {
      await router.navigate(-1);
    });
    await user.type(searchBox(), "ana");

    // act
    await act(async () => {
      await router.navigate(1);
    });

    // assert
    expect(router.state.location.search).toBe("?q=bea");
    expect(searchBox()).toHaveValue("bea");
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

function shownNames(): string[] {
  return bodyRows().map(
    (row) =>
      within(row).getAllByRole("cell")[0].querySelector("p")?.textContent ?? "",
  );
}

function statusCellOf(name: string): HTMLElement {
  const row = bodyRows().find(
    (candidate) => within(candidate).queryByText(name) !== null,
  );

  if (!row) {
    throw new Error(`No row for ${name}.`);
  }

  return within(row).getAllByRole("cell")[1];
}

function rowCells(index: number): string[] {
  return within(bodyRows()[index])
    .getAllByRole("cell")
    .slice(1)
    .map((cell) => cell.textContent ?? "");
}

function searchBox(): HTMLElement {
  return screen.getByRole("searchbox", { name: "Search by name or email" });
}

type LayoutLoader = () => Promise<null> | null;

// The page skips its own loader when only its listing changes; in the app it
// is the coach layout above it that keeps each search navigation loading.
function coachLayoutHeldAfterFirstLoad(): {
  loader: LayoutLoader;
  releaseInOrder: () => Promise<void>;
} {
  const heldAnswers: Array<() => void> = [];
  let loads = 0;

  return {
    loader: () => {
      loads += 1;

      if (loads === 1) {
        return null;
      }

      return new Promise((resolve) => {
        heldAnswers.push(() => resolve(null));
      });
    },
    releaseInOrder: async () => {
      for (const answer of heldAnswers.splice(0)) {
        await act(async () => {
          answer();
        });
      }
    },
  };
}

function ClientPageStandIn() {
  const { clientId } = useParams();

  return <h1>{`Client ${clientId}`}</h1>;
}

type ClientsPageOptions = {
  avatarUrls?: Record<string, string | null>;
  clients?: ClientRoster["clients"];
  coachLayoutLoader?: LayoutLoader;
  url?: string;
};

async function renderClientsRouter(options?: ClientsPageOptions) {
  const user = userEvent.setup();
  const roster = {
    avatarUrls: options?.avatarUrls ?? {},
    clients: options?.clients === undefined ? ROSTER : options.clients,
  };
  const loadRoster = vi.fn(() => roster);
  const clientsRoute = {
    Component: CoachClientsRoute,
    loader: loadRoster,
    path: COACH_CLIENTS_PATH,
    shouldRevalidate,
  };
  const router = createMemoryRouter(
    [
      options?.coachLayoutLoader
        ? { children: [clientsRoute], loader: options.coachLayoutLoader }
        : clientsRoute,
      {
        Component: ClientPageStandIn,
        path: `${COACH_CLIENTS_PATH}/:clientId`,
      },
    ],
    { initialEntries: [options?.url ?? COACH_CLIENTS_PATH] },
  );

  render(<RouterProvider router={router} />);
  await waitFor(() => {
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
  });

  return { loadRoster, router, user };
}

async function renderClientsPage(options?: ClientsPageOptions) {
  const { user } = await renderClientsRouter(options);

  return user;
}
