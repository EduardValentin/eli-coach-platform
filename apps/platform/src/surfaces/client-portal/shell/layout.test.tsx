// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { SignOutButton } from "@clerk/react-router";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import type { PropsWithChildren } from "react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureAxe } from "vitest-axe";

vi.mock("@clerk/react-router", () => ({
  SignOutButton: vi.fn(({ children }: PropsWithChildren) => children),
}));

import type { ClientCheckIn } from "~/bounded-contexts/clients/check-ins/public/check-ins";
import type { NotificationBellReply } from "~/bounded-contexts/clients/notifications/public/notifications";
import { NOTIFICATIONS_API_PATHS } from "~/bounded-contexts/clients/notifications/public/paths";
import { CLIENT_CHECK_IN_FORM_PATH } from "~/bounded-contexts/programs/check-in-forms/public/paths";

import type { ClientShellPresentation } from "./client-identity-presentation";
import ClientLayoutRoute, { meta } from "./layout";
import type { ClientNavigationCounts } from "./navigation-links";

const ANA: ClientShellPresentation = {
  displayName: "Ana Popescu",
  greeting: "Welcome back, Ana.",
};

const WAITING_CHECK_INS = /^Check-ins ?\(2 waiting on you\)$/;

const NEXT_CHECK_IN: ClientCheckIn = {
  id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  seriesId: null,
  kind: "ad_hoc",
  status: "approved",
  tab: "upcoming",
  initiatedBy: "client",
  proposedBy: "client",
  awaitsViewer: false,
  viewerMayWithdraw: false,
  viewerProposal: "allowed",
  viewerMayCancel: true,
  newTimeWaits: false,
  isWaitingRequest: false,
  startsAt: "2026-10-14T07:00:00.000Z",
  endsAt: "2026-10-14T08:00:00.000Z",
  joinEmphasisFrom: "2026-10-14T06:50:00.000Z",
  earlierStartsAt: null,
  moves: 0,
  note: null,
  newTimeNote: null,
};

const APPROVED_BELL: NotificationBellReply = {
  notifications: [
    {
      id: "1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e",
      kind: "check-in.approved",
      facts: {
        checkInId: NEXT_CHECK_IN.id,
        startsAt: NEXT_CHECK_IN.startsAt,
      },
      arrivedAt: "2026-10-13T07:00:00.000Z",
      unread: true,
    },
  ],
  unreadCount: 1,
  checkedAt: "2026-10-13T08:00:00.000Z",
};

const axe = configureAxe({ rules: { "color-contrast": { enabled: false } } });

function ProfilePage() {
  return <h1>Her profile</h1>;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    matches: query.includes("min-width"),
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

type ClientShellReads = Partial<ClientNavigationCounts> & {
  bell?: NotificationBellReply;
  nextCheckIn?: ClientCheckIn | null;
};

function renderClientLayout(
  presentation: ClientShellPresentation = ANA,
  entry = "/client",
  reads: ClientShellReads = {},
) {
  const RoutesStub = createRoutesStub([
    {
      children: [
        { Component: () => <p>Dashboard page</p>, index: true },
        { Component: () => <h1>Her program</h1>, path: "program" },
        {
          Component: () => <h1>An exercise</h1>,
          path: "exercises/:exerciseId",
        },
        {
          Component: () => <h1>A recipe</h1>,
          path: "recipes/:placedRecipeId",
        },
        { Component: () => <h1>Her check-ins</h1>, path: "checkins" },
        {
          Component: () => <h1>Her check-in form</h1>,
          path: CLIENT_CHECK_IN_FORM_PATH,
        },
        { Component: ProfilePage, path: "profile" },
        { Component: () => <h1>Her resources</h1>, path: "resources" },
        { Component: () => <h1>Her settings</h1>, path: "settings" },
      ],
      Component: ClientLayoutRoute,
      loader: () => ({
        avatarUrl: null,
        presentation,
        nextCheckIn: null,
        unopenedResources: 0,
        checkInsAwaiting: 0,
        bell: {
          notifications: [],
          unreadCount: 0,
          checkedAt: "2026-10-13T08:00:00.000Z",
        },
        ...reads,
      }),
      path: "/client",
    },
    {
      action: () => ({ status: "marked" }),
      path: NOTIFICATIONS_API_PATHS.read,
    },
  ]);

  return render(
    <MotionConfig reducedMotion="always">
      <RoutesStub initialEntries={[entry]} />
    </MotionConfig>,
  );
}

describe("ClientLayoutRoute", () => {
  it("labels every landmark of the client shell", async () => {
    // arrange, act
    renderClientLayout();

    // assert
    expect(
      await screen.findByRole("complementary", {
        name: "Client portal sidebar",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Client portal navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("banner", { name: "Client portal top bar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Client portal tabs" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveTextContent("Dashboard page");
  });

  it("lists the dashboard, her program, her check-ins, her profile, her resources and her settings, marking the dashboard as the page being read", async () => {
    // arrange, act
    renderClientLayout();

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const links = within(navigation).getAllByRole("link");

    expect(links.map((link) => link.textContent)).toEqual([
      "Dashboard",
      "Program",
      "Check-ins",
      "Profile",
      "Resources",
      "Settings",
    ]);
    expect(links[0]).toHaveAttribute("href", "/client");
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(links[1]).toHaveAttribute("href", "/client/program");
    expect(links[1]).not.toHaveAttribute("aria-current");
    expect(links[2]).toHaveAttribute("href", "/client/checkins");
    expect(links[2]).not.toHaveAttribute("aria-current");
    expect(links[3]).toHaveAttribute("href", "/client/profile");
    expect(links[3]).not.toHaveAttribute("aria-current");
    expect(links[4]).toHaveAttribute("href", "/client/resources");
    expect(links[4]).not.toHaveAttribute("aria-current");
    expect(links[5]).toHaveAttribute("href", "/client/settings");
    expect(links[5]).not.toHaveAttribute("aria-current");
  });

  it("puts the dashboard, her program, her check-ins and her profile in the tab bar and leaves her resources and settings to the More sheet", async () => {
    // arrange, act
    renderClientLayout();

    // assert
    const tabs = await screen.findByRole("navigation", {
      name: "Client portal tabs",
    });

    expect(
      within(tabs)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Dashboard", "Program", "Check-ins", "Profile"]);
    expect(
      within(tabs).getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: "Program" })).toHaveAttribute(
      "href",
      "/client/program",
    );
    expect(
      within(tabs).getByRole("link", { name: "Check-ins" }),
    ).toHaveAttribute("href", "/client/checkins");
    expect(within(tabs).getByRole("link", { name: "Profile" })).toHaveAttribute(
      "href",
      "/client/profile",
    );
    expect(
      within(tabs).queryByRole("link", { name: "Resources" }),
    ).not.toBeInTheDocument();
    expect(
      within(tabs).queryByRole("link", { name: "Settings" }),
    ).not.toBeInTheDocument();
  });

  it("marks her resources and the More tab as holding something new while she has an unopened resource", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", { unopenedResources: 2 });
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const resources = within(navigation).getByRole("link", {
      name: /^Resources/,
    });
    const settings = within(navigation).getByRole("link", { name: "Settings" });
    const more = screen.getByRole("button", { name: /^More/ });

    // act
    await user.click(more);

    // assert
    expect(resources).toHaveTextContent("Resources (new)");
    expect(resources).toHaveAttribute("href", "/client/resources");
    expect(settings).toHaveTextContent(/^Settings$/);
    expect(more).toHaveTextContent("More (new)");
    const sheet = await screen.findByRole("dialog", { name: "More" });
    const sheetResources = within(
      within(sheet).getByRole("navigation", { name: "Client portal more" }),
    ).getByRole("link", { name: /^Resources/ });
    expect(sheetResources).toHaveTextContent("Resources (new)");
    expect(sheetResources).toHaveAttribute("href", "/client/resources");
  });

  it("leaves her resources and the More tab unmarked once she has opened everything", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", { unopenedResources: 0 });
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const resources = within(navigation).getByRole("link", {
      name: "Resources",
    });
    const more = screen.getByRole("button", { name: "More" });

    // act
    await user.click(more);

    // assert
    expect(resources).toHaveTextContent(/^Resources$/);
    expect(more).toHaveTextContent(/^More$/);
    const sheet = await screen.findByRole("dialog", { name: "More" });
    expect(
      within(
        within(sheet).getByRole("navigation", { name: "Client portal more" }),
      ).getByRole("link", { name: "Resources" }),
    ).toHaveTextContent(/^Resources$/);
    expect(screen.queryByText(/\(new\)/)).not.toBeInTheDocument();
  });

  it("counts the check-ins waiting for her answer on the Check-ins entry and tab, leaving More unmarked", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client", { checkInsAwaiting: 2 });

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const tabs = screen.getByRole("navigation", { name: "Client portal tabs" });

    expect(
      within(navigation).getByRole("link", { name: WAITING_CHECK_INS }),
    ).toHaveAttribute("href", "/client/checkins");
    expect(
      within(tabs).getByRole("link", { name: WAITING_CHECK_INS }),
    ).toHaveAttribute("href", "/client/checkins");
    expect(screen.getByRole("button", { name: "More" })).toBeInTheDocument();
  });

  it("shows no count on her check-ins while nothing waits for her answer", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client", { checkInsAwaiting: 0 });

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });

    expect(
      within(navigation).getByRole("link", { name: "Check-ins" }),
    ).toHaveTextContent(/^Check-ins$/);
    expect(screen.queryByText(/waiting on you/)).not.toBeInTheDocument();
  });

  it("marks her program as the page being read on the program page", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client/program");

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const tabs = screen.getByRole("navigation", { name: "Client portal tabs" });

    expect(
      within(navigation).getByRole("link", { name: "Program" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: "Program" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(navigation).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it.each([
    ["an exercise", "/client/exercises/ex-1"],
    ["a recipe", "/client/recipes/placed-1"],
  ])("marks her program as the page being read on %s page", async (_, page) => {
    // arrange, act
    renderClientLayout(ANA, page);

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });
    const tabs = screen.getByRole("navigation", { name: "Client portal tabs" });

    expect(
      within(navigation).getByRole("link", { name: "Program" }),
    ).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: "Program" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(navigation).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("marks her check-ins as the page being read on the check-ins page", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client/checkins");

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });

    expect(
      within(navigation).getByRole("link", { name: "Check-ins" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks her profile as the page being read on the profile page", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client/profile");

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });

    expect(
      within(navigation).getByRole("link", { name: "Profile" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(navigation).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("names the client in the sidebar and the top bar", async () => {
    // arrange, act
    renderClientLayout();

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    const topBar = screen.getByRole("banner", {
      name: "Client portal top bar",
    });

    expect(within(sidebar).getByText("Ana Popescu")).toBeInTheDocument();
    expect(within(topBar).getByText("Ana Popescu")).toBeInTheDocument();
  });

  it("names an account with no client record plainly as Client", async () => {
    // arrange, act
    renderClientLayout({ displayName: "Client", greeting: "Welcome back." });

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });

    expect(within(sidebar).getByText("Client")).toBeInTheDocument();
  });

  it("links her name to her profile in the sidebar and the top bar", async () => {
    // arrange, act
    renderClientLayout();

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    const topBar = screen.getByRole("banner", {
      name: "Client portal top bar",
    });

    expect(
      within(sidebar).getByRole("link", { name: "Ana Popescu" }),
    ).toHaveAttribute("href", "/client/profile");
    expect(
      within(topBar).getByRole("link", { name: "Ana Popescu" }),
    ).toHaveAttribute("href", "/client/profile");
  });

  it("closes the More sheet when she follows her name to her profile", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout();
    await user.click(await screen.findByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog", { name: "More" });

    // act
    await user.click(within(sheet).getByRole("link", { name: "Ana Popescu" }));

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "More" }),
      ).not.toBeInTheDocument();
    });
    expect(
      await screen.findByRole("heading", { name: "Her profile" }),
    ).toBeInTheDocument();
  });

  it("carries her notification bell in the sidebar and the top bar, and no way back to the public site", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client", { bell: APPROVED_BELL });

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    const topBar = screen.getByRole("banner", {
      name: "Client portal top bar",
    });
    expect(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    ).toBeInTheDocument();
    expect(
      within(topBar).getByRole("button", { name: "Notifications, 1 unread" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Public Site" }),
    ).not.toBeInTheDocument();
  });

  it("words a check-in notification for her, naming her coach, and opens her check-in", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", { bell: APPROVED_BELL });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const row = within(bell).getByRole("link");
    expect(row).toHaveTextContent("Check-in approved");
    expect(row).toHaveTextContent(/Eli approved the check-in on /);
    expect(row).toHaveAttribute(
      "href",
      `/client/checkins?checkin=${NEXT_CHECK_IN.id}`,
    );
  });

  it("lists a published program in her bell beside a check-in item, linking to her program", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", {
      bell: {
        ...APPROVED_BELL,
        notifications: [
          {
            id: "2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f",
            kind: "program.published",
            facts: { publication: "first" },
            arrivedAt: "2026-10-13T07:30:00.000Z",
            unread: true,
          },
          ...APPROVED_BELL.notifications,
        ],
        unreadCount: 2,
      },
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 2 unread" }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const rows = within(bell).getAllByRole("link");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Your program is ready");
    expect(rows[0]).toHaveTextContent("Eli published your program.");
    expect(rows[0]).toHaveAttribute("href", "/client/program");
    expect(rows[1]).toHaveTextContent("Check-in approved");
  });

  it("lists a due check-in form in her bell and opens the form from it", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", {
      bell: {
        ...APPROVED_BELL,
        notifications: [
          {
            id: "3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a",
            kind: "check-in-form.due",
            facts: {},
            arrivedAt: "2026-10-13T07:00:00.000Z",
            unread: true,
          },
        ],
      },
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    );
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const row = within(bell).getByRole("link", {
      name: /Your check-in form is due/,
    });

    // act
    await user.click(row);

    // assert
    expect(row).toHaveTextContent("Tell Eli how your training has been going.");
    expect(
      await screen.findByRole("heading", { name: "Her check-in form" }),
    ).toBeInTheDocument();
  });

  it("lists the reminder of a check-in form still due in her bell and opens the form from it", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", {
      bell: {
        ...APPROVED_BELL,
        notifications: [
          {
            id: "4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b",
            kind: "check-in-form.reminder",
            facts: {},
            arrivedAt: "2026-10-13T07:00:00.000Z",
            unread: true,
          },
        ],
      },
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    );
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const row = within(bell).getByRole("link", {
      name: /Your check-in form is still due/,
    });

    // act
    await user.click(row);

    // assert
    expect(row).toHaveTextContent("A few minutes to tell Eli how it's going.");
    expect(
      await screen.findByRole("heading", { name: "Her check-in form" }),
    ).toBeInTheDocument();
  });

  it("does not list a sent check-in form, which is the coach's news", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", {
      bell: {
        ...APPROVED_BELL,
        notifications: [
          {
            id: "4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b",
            kind: "check-in-form.sent",
            facts: {
              formId: "2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f",
              clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
              clientName: "Maria Ionescu",
              pain: "reported",
            },
            arrivedAt: "2026-10-13T07:30:00.000Z",
            unread: true,
          },
          ...APPROVED_BELL.notifications,
        ],
        unreadCount: 2,
      },
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: /^Notifications/ }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const rows = within(bell).getAllByRole("link");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Check-in approved");
  });

  it("still lists the check-in item when a program item's facts are unreadable", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", {
      bell: {
        ...APPROVED_BELL,
        notifications: [
          {
            id: "2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f",
            kind: "program.published",
            facts: {},
            arrivedAt: "2026-10-13T07:30:00.000Z",
            unread: true,
          },
          ...APPROVED_BELL.notifications,
        ],
        unreadCount: 2,
      },
    });
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: /^Notifications/ }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const rows = within(bell).getAllByRole("link");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent("Check-in approved");
  });

  it("marks her settings as the page being read on the settings page", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client/settings");

    // assert
    const navigation = await screen.findByRole("navigation", {
      name: "Client portal navigation",
    });

    expect(
      within(navigation).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("closes the More sheet when she follows Settings from it", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout();
    await user.click(await screen.findByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog", { name: "More" });

    // act
    await user.click(
      within(
        within(sheet).getByRole("navigation", { name: "Client portal more" }),
      ).getByRole("link", { name: "Settings" }),
    );

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "More" }),
      ).not.toBeInTheDocument();
    });
    expect(
      await screen.findByRole("heading", { name: "Her settings" }),
    ).toBeInTheDocument();
  });

  it("opens the More sheet with her name and a way to sign out to the public home", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout();

    // act
    await user.click(await screen.findByRole("button", { name: "More" }));

    // assert
    const sheet = await screen.findByRole("dialog", { name: "More" });

    expect(within(sheet).getByText("Ana Popescu")).toBeInTheDocument();
    expect(
      within(sheet).getByRole("button", { name: "Sign out" }),
    ).toBeEnabled();
    expect(vi.mocked(SignOutButton)).toHaveBeenCalledWith(
      expect.objectContaining({ redirectUrl: "/" }),
      undefined,
    );
  });

  it("shows her next check-in below the sidebar navigation with a way to join it", async () => {
    // arrange, act
    renderClientLayout(ANA, "/client", { nextCheckIn: NEXT_CHECK_IN });

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Client portal sidebar",
    });
    const widget = within(sidebar).getByRole("region", {
      name: "Next check-in",
    });
    expect(
      within(sidebar).getByRole("navigation", {
        name: "Client portal navigation",
      }),
    ).not.toContainElement(widget);
    expect(
      within(widget).getByRole("link", { name: "Join Meet" }),
    ).toHaveAttribute("href", `/client/checkins/${NEXT_CHECK_IN.id}/join`);
  });

  it("shows her next check-in in the More sheet with a way to manage her check-ins", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", { nextCheckIn: NEXT_CHECK_IN });

    // act
    await user.click(await screen.findByRole("button", { name: "More" }));

    // assert
    const sheet = await screen.findByRole("dialog", { name: "More" });
    const widget = within(sheet).getByRole("region", {
      name: "Next check-in",
    });
    expect(
      within(sheet).getByRole("navigation", { name: "Client portal more" }),
    ).not.toContainElement(widget);
    expect(
      within(widget).getByRole("link", { name: "Manage check-ins" }),
    ).toHaveAttribute("href", "/client/checkins");
  });

  it("shows no next check-in anywhere while she has none coming", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientLayout(ANA, "/client", { nextCheckIn: null });
    await screen.findByRole("complementary", { name: "Client portal sidebar" });

    // act
    await user.click(screen.getByRole("button", { name: "More" }));

    // assert
    await screen.findByRole("dialog", { name: "More" });
    expect(
      screen.queryByRole("region", { name: "Next check-in" }),
    ).not.toBeInTheDocument();
  });

  it("passes the axe checks with her next check-in in the sidebar", async () => {
    // arrange
    const { baseElement } = renderClientLayout(ANA, "/client", {
      nextCheckIn: NEXT_CHECK_IN,
    });
    await screen.findByRole("complementary", { name: "Client portal sidebar" });

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("titles the installed client portal Evoa", () => {
    // arrange, act
    const descriptors = meta({} as Parameters<typeof meta>[0]);

    // assert
    expect(descriptors).toEqual([
      { title: "Evoa" },
      {
        name: "description",
        content: "Your coaching home: your program, check-ins and progress.",
      },
      { name: "theme-color", content: "#ffffff" },
    ]);
  });
});
