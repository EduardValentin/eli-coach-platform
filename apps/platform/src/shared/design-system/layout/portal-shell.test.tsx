// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Activity,
  Calendar,
  CalendarCheck,
  Droplet,
  FolderOpen,
  LayoutDashboard,
  MessageSquare,
  Settings,
  UserCircle,
  Users,
} from "lucide-react";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Link, MemoryRouter } from "react-router";
import { configureAxe } from "vitest-axe";

import { MAIN_CONTENT_ID } from "../lib/constants";
import { PortalShell, type PortalNavigationLink } from "./portal-shell";

const axe = configureAxe({
  rules: {
    "color-contrast": { enabled: false },
  },
});

afterEach(() => {
  cleanup();
});

const portalLinks = [
  { href: "/coach", label: "Dashboard", icon: LayoutDashboard },
  { href: "/coach/clients", label: "Clients", icon: Users },
] as const;

type ShellOptions = {
  initialPath?: string;
  links?: readonly PortalNavigationLink[];
  reducedMotion?: "always" | "never";
  topBarActions?: ReactNode;
};

function renderShell(options: ShellOptions = {}) {
  const {
    initialPath = "/coach",
    links = portalLinks,
    reducedMotion = "always",
    topBarActions,
  } = options;

  return render(
    <MotionConfig reducedMotion={reducedMotion}>
      <MemoryRouter initialEntries={[initialPath]}>
        <PortalShell
          asideLabel="Coach portal sidebar"
          brand={<p>Evoa</p>}
          links={links}
          mobileNavigation={{
            kind: "drawer",
            label: "Coach portal mobile navigation",
          }}
          navigationLabel="Coach portal navigation"
          topBarActions={topBarActions}
          topBarBrand={<p>Coach Portal</p>}
          topBarLabel="Coach portal top bar"
        >
          <div>Coach content</div>
        </PortalShell>
      </MemoryRouter>
    </MotionConfig>,
  );
}

function queryMobileNavigation() {
  return screen.queryByRole("dialog", {
    name: "Coach portal mobile navigation",
  });
}

const clientLinks = [
  { href: "/client", label: "Dashboard", icon: Activity },
  { href: "/client/checkins", label: "Check-ins", icon: CalendarCheck },
  { href: "/client/profile", label: "Profile", icon: UserCircle },
  { href: "/client/plan", label: "My Plan", icon: Calendar },
  { href: "/client/messages", label: "Messages", icon: MessageSquare },
  { href: "/client/cycle", label: "Cycle", icon: Droplet },
  { href: "/client/settings", label: "Settings", icon: Settings },
] as const;

type ClientShellOptions = {
  initialPath?: string;
  links?: readonly PortalNavigationLink[];
  reducedMotion?: "always" | "never";
  tabs?: readonly PortalNavigationLink[];
  widget?: ReactNode;
};

function renderClientShell(options: ClientShellOptions = {}) {
  const {
    initialPath = "/client",
    links = clientLinks,
    reducedMotion = "always",
    tabs = clientLinks.slice(0, 5),
    widget,
  } = options;

  return render(
    <MotionConfig reducedMotion={reducedMotion}>
      <MemoryRouter initialEntries={[initialPath]}>
        <PortalShell
          asideLabel="Client portal sidebar"
          brand={<p>Sidebar name block</p>}
          links={links}
          mobileNavigation={{
            kind: "tabs",
            sheet: {
              footer: <button type="button">Sign out</button>,
              renderHeader: (closeSheet) => (
                <Link onClick={closeSheet} to="/client/profile">
                  Sheet name block
                </Link>
              ),
              navigationLabel: "Client portal more",
              title: "More",
              widget,
            },
            tabs,
            tabsLabel: "Client portal tabs",
          }}
          navigationLabel="Client portal navigation"
          sidebarWidget={widget}
          topBarBrand={<p>Top bar name block</p>}
          topBarLabel="Client portal top bar"
        >
          <div>Client content</div>
        </PortalShell>
      </MemoryRouter>
    </MotionConfig>,
  );
}

function getMoreButton() {
  return screen.getByRole("button", { name: "More" });
}

async function openMoreSheet(
  user: ReturnType<typeof userEvent.setup>,
  moreName: string | RegExp = "More",
) {
  await user.click(screen.getByRole("button", { name: moreName }));

  return screen.findByRole("dialog", { name: "More" });
}

async function openMobileMenu(user: ReturnType<typeof userEvent.setup>) {
  const toggle = screen.getByRole("button", { name: "Open menu" });
  toggle.focus();
  await user.keyboard("{Enter}");

  return screen.findByRole("dialog", {
    name: "Coach portal mobile navigation",
  });
}

describe("PortalShell landmarks", () => {
  it("renders a labeled sidebar, labeled navigation, the main landmark, and a skip link", () => {
    // arrange, act
    renderShell();

    // assert
    expect(
      screen.getByRole("complementary", { name: "Coach portal sidebar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Coach portal navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("banner", { name: "Coach portal top bar" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveAttribute("id", MAIN_CONTENT_ID);
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveAttribute("href", `#${MAIN_CONTENT_ID}`);
  });

  it("renders the brand blocks and the page content", () => {
    // arrange, act
    renderShell();

    // assert
    expect(screen.getByText("Evoa")).toBeInTheDocument();
    expect(screen.getByText("Coach Portal")).toBeInTheDocument();
    expect(screen.getByText("Coach content")).toBeInTheDocument();
  });
});

describe("PortalShell active link", () => {
  it("marks the link matching the current path as the current page", () => {
    // arrange, act
    renderShell({ initialPath: "/coach" });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });

    expect(
      within(sidebar).getByRole("link", { name: "Dashboard" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(sidebar).getByRole("link", { name: "Clients" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("marks only the longest matching link on a nested path", () => {
    // arrange, act
    renderShell({ initialPath: "/coach/clients/42" });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });

    expect(
      within(sidebar).getByRole("link", { name: "Clients" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(sidebar).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });
});

describe("PortalShell covered paths", () => {
  it("marks the link that covers a page outside its own address as the current page", () => {
    // arrange, act
    renderShell({
      initialPath: "/coach/library/7",
      links: [
        ...portalLinks.slice(0, 1),
        { ...portalLinks[1], covers: ["/coach/library"] },
      ],
    });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });

    expect(
      within(sidebar).getByRole("link", { name: "Clients" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(sidebar).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });
});

describe("PortalShell navigation link styling", () => {
  it("leaves the link's own typography to the label it wraps", () => {
    // arrange, act
    renderShell({ initialPath: "/coach" });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });
    const link = within(sidebar).getByRole("link", { name: "Dashboard" });

    expect(link).not.toHaveClass("text-sm");
    expect(link).not.toHaveClass("font-medium");
    expect(within(link).getByText("Dashboard")).toHaveClass(
      "text-sm",
      "font-medium",
    );
  });

  it("tints the current page's link with the portal's interaction colour", () => {
    // arrange, act
    renderShell({ initialPath: "/coach" });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });

    expect(
      within(sidebar).getByRole("link", { name: "Dashboard" }),
    ).toHaveClass("bg-primary-soft", "text-primary");
  });

  it("thickens the current page's icon stroke and leaves the others regular", () => {
    // arrange, act
    renderShell({ initialPath: "/coach" });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Coach portal sidebar",
    });
    const currentIcon = within(sidebar)
      .getByRole("link", { name: "Dashboard" })
      .querySelector("svg");
    const otherIcon = within(sidebar)
      .getByRole("link", { name: "Clients" })
      .querySelector("svg");

    expect(currentIcon).toHaveAttribute("stroke-width", "2.5");
    expect(otherIcon).toHaveAttribute("stroke-width", "2");
  });
});

describe("PortalShell content width", () => {
  it("caps its content at the width both portals share", () => {
    // arrange, act
    renderShell({ initialPath: "/coach" });

    // assert
    const main = screen.getByRole("main");

    expect(main.firstElementChild).toHaveClass("max-w-portal");
  });
});

describe("PortalShell tab bar clearance", () => {
  it("keeps its content and anything floating in it clear of the tab bar by one shared clearance", () => {
    // arrange, act
    renderClientShell();

    // assert
    expect(screen.getByRole("main")).toHaveClass(
      "[--portal-tab-bar-clearance:calc(env(safe-area-inset-bottom)+5rem)]",
      "pb-(--portal-tab-bar-clearance)",
    );
  });
});

describe("PortalShell mobile menu", () => {
  it("opens through the keyboard-operable toggle and moves focus into the menu", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // act
    const menu = await openMobileMenu(user);

    // assert
    expect(
      within(menu).getByRole("navigation", {
        name: "Coach portal navigation",
      }),
    ).toBeInTheDocument();
    expect(within(menu).queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      within(menu).getByRole("link", { name: "Dashboard" }),
    ).toBeInTheDocument();
    expect(menu.contains(document.activeElement)).toBe(true);
  });

  it("leaves the top bar's brand as the only one while the drawer is open", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();

    // act
    const menu = await openMobileMenu(user);

    // assert
    expect(within(menu).getByText("Coach Portal")).toBeInTheDocument();
    expect(within(menu).queryByText("Evoa")).not.toBeInTheDocument();
  });

  it("closes on Escape and returns focus to the toggle", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();
    await openMobileMenu(user);

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(queryMobileNavigation()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });

  it("closes when the viewport crosses the desktop breakpoint and focuses the main content", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();
    const menuTrigger = screen.getByRole("button", { name: "Open menu" });
    await openMobileMenu(user);

    // act
    menuTrigger.style.display = "none";
    window.dispatchEvent(new Event("resize"));

    // assert
    await waitFor(() => {
      expect(queryMobileNavigation()).not.toBeInTheDocument();
    });
    expect(document.body).not.toHaveAttribute("data-scroll-locked");
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });

  it("keeps Tab cycling between the open menu and the toggle", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();
    const menu = await openMobileMenu(user);
    const toggle = screen.getByRole("button", { name: "Close menu" });

    // act, assert — a full lap of Tab presses never leaves the reachable set
    for (let press = 0; press < 6; press += 1) {
      await user.tab();
      const active = document.activeElement;
      expect(menu.contains(active) || active === toggle).toBe(true);
    }
  });

  it("returns focus to the toggle once the drawer finishes closing", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell({ reducedMotion: "never" });
    await openMobileMenu(user);

    // act
    await user.click(screen.getByRole("button", { name: "Close menu" }));

    // assert
    await waitFor(() => {
      expect(queryMobileNavigation()).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });

  it("closes immediately when a top-bar action runs from the open menu", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell({
      reducedMotion: "never",
      topBarActions: <button type="button">Notifications</button>,
    });
    const menu = await openMobileMenu(user);

    // act
    await user.click(
      within(menu).getByRole("button", { name: "Notifications" }),
    );

    // assert
    expect(queryMobileNavigation()).not.toBeInTheDocument();
  });

  it("closes when a navigation link inside the menu is activated", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell();
    const menu = await openMobileMenu(user);

    // act
    await user.click(within(menu).getByRole("link", { name: "Clients" }));

    // assert
    expect(queryMobileNavigation()).not.toBeInTheDocument();
  });
});

describe("PortalShell accessibility", () => {
  it("has no obvious axe violations with the menu closed", async () => {
    // arrange
    const { baseElement } = renderShell();

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("has no obvious axe violations with the menu open", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderShell();
    await openMobileMenu(user);

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });
});

describe("PortalShell tab navigation", () => {
  it("renders a labeled top bar, tab bar, sidebar and navigation without a menu toggle", () => {
    // arrange, act
    renderClientShell();

    // assert
    expect(
      screen.getByRole("banner", { name: "Client portal top bar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Client portal tabs" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Client portal sidebar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Client portal navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Top bar name block")).toBeInTheDocument();
    expect(screen.getByText("Client content")).toBeInTheDocument();
  });

  it("puts at most four tabs on the bar, followed by More", () => {
    // arrange, act
    renderClientShell();

    // assert
    const tabBar = screen.getByRole("navigation", {
      name: "Client portal tabs",
    });
    const tabs = within(tabBar).getAllByRole("link");

    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "Dashboard",
      "Check-ins",
      "Profile",
      "My Plan",
    ]);
    expect(within(tabBar).getByRole("button", { name: "More" })).toBeVisible();
  });

  it("marks the current page's tab and tints it with the portal's interaction colour", () => {
    // arrange, act
    renderClientShell({ initialPath: "/client/checkins" });

    // assert
    const tabBar = screen.getByRole("navigation", {
      name: "Client portal tabs",
    });
    const currentTab = within(tabBar).getByRole("link", { name: "Check-ins" });

    expect(currentTab).toHaveAttribute("aria-current", "page");
    expect(currentTab).toHaveClass("bg-primary-soft", "text-primary");
    expect(
      within(tabBar).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("lists every link left off the bar in the sheet", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();

    // act
    const sheet = await openMoreSheet(user);

    // assert
    const sheetNavigation = within(sheet).getByRole("navigation", {
      name: "Client portal more",
    });

    expect(
      within(sheetNavigation)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Messages", "Cycle", "Settings"]);
  });

  it("renders the sheet with its header and footer but no navigation when every link is on the bar", async () => {
    // arrange
    const user = userEvent.setup();
    const dashboardOnly = clientLinks.slice(0, 1);
    renderClientShell({ links: dashboardOnly, tabs: dashboardOnly });

    // act
    const sheet = await openMoreSheet(user);

    // assert
    expect(within(sheet).queryByRole("navigation")).not.toBeInTheDocument();
    expect(within(sheet).getByText("Sheet name block")).toBeInTheDocument();
    expect(
      within(sheet).getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
  });

  it("shows More collapsed while the sheet is closed", () => {
    // arrange, act
    renderClientShell();

    // assert
    expect(getMoreButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("expands More and points it at the open sheet", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();

    // act
    const sheet = await openMoreSheet(user);

    // assert
    const moreBehindTheSheet = screen.getByRole("button", {
      hidden: true,
      name: "More",
    });

    expect(moreBehindTheSheet).toHaveAttribute("aria-expanded", "true");
    expect(moreBehindTheSheet).toHaveAttribute("aria-controls", sheet.id);
  });

  it("marks More active while a sheet link is the current page", () => {
    // arrange, act
    renderClientShell({ initialPath: "/client/cycle" });

    // assert
    expect(getMoreButton()).toHaveClass("bg-primary-soft", "text-primary");
  });

  it("marks the current page's link inside the sheet", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell({ initialPath: "/client/cycle" });

    // act
    const sheet = await openMoreSheet(user);

    // assert
    expect(within(sheet).getByRole("link", { name: "Cycle" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("closes the sheet on Escape and returns focus to More", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();
    await openMoreSheet(user);

    // act
    await user.keyboard("{Escape}");

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(getMoreButton()).toHaveFocus();
    expect(getMoreButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the sheet when one of its links is activated", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();
    const sheet = await openMoreSheet(user);

    // act
    await user.click(within(sheet).getByRole("link", { name: "Cycle" }));

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("closes the sheet when a link in its header is followed", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();
    const sheet = await openMoreSheet(user);

    // act
    await user.click(
      within(sheet).getByRole("link", { name: "Sheet name block" }),
    );

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("closes the sheet when the viewport crosses the desktop breakpoint and focuses the main content", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();
    const tabBar = screen.getByRole("navigation", {
      name: "Client portal tabs",
    });
    await openMoreSheet(user);

    // act
    tabBar.style.display = "none";
    window.dispatchEvent(new Event("resize"));

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });

  it("renders the sheet in place under reduced motion", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell({ reducedMotion: "always" });

    // act
    const sheet = await openMoreSheet(user);

    // assert
    expect(sheet.style.transform).toBe("");
  });
});

const markedResourcesLinks: readonly PortalNavigationLink[] = [
  ...clientLinks,
  {
    href: "/client/resources",
    label: "Resources",
    icon: FolderOpen,
    marked: true,
  },
];

const markedProfileLinks: readonly PortalNavigationLink[] = clientLinks.map(
  (link) => (link.label === "Profile" ? { ...link, marked: true } : link),
);

function markedName(label: string) {
  return new RegExp(`^${label} ?\\(new\\)$`);
}

function queryAttentionDot(container: ParentNode) {
  return container.querySelector<HTMLElement>('[data-parity="attention-dot"]');
}

function getSidebarLink(name: RegExp) {
  const sidebar = screen.getByRole("complementary", {
    name: "Client portal sidebar",
  });

  return within(sidebar).getByRole("link", { name });
}

describe("PortalShell marked navigation link", () => {
  it("names a marked sidebar link as new and draws its dot after the label", () => {
    // arrange, act
    renderClientShell({ links: markedResourcesLinks });

    // assert
    const link = getSidebarLink(markedName("Resources"));
    const dot = queryAttentionDot(link);

    expect(link).toHaveTextContent("Resources (new)");
    expect(dot).toHaveAttribute("aria-hidden", "true");
    expect(link.lastElementChild).toBe(dot);
  });

  it("names a marked link in the coach's drawer as new and draws its dot", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell({
      links: [portalLinks[0], { ...portalLinks[1], marked: true }],
    });

    // act
    const menu = await openMobileMenu(user);

    // assert
    const link = within(menu).getByRole("link", {
      name: markedName("Clients"),
    });

    expect(link).toHaveTextContent("Clients (new)");
    expect(queryAttentionDot(link)).toBeInTheDocument();
    expect(
      queryAttentionDot(within(menu).getByRole("link", { name: "Dashboard" })),
    ).toBeNull();
  });

  it("names a marked sheet link as new and draws its dot before the chevron", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell({ links: markedResourcesLinks });

    // act
    const sheet = await openMoreSheet(user, markedName("More"));

    // assert
    const link = within(sheet).getByRole("link", {
      name: markedName("Resources"),
    });
    const dot = queryAttentionDot(link);

    expect(link).toHaveTextContent("Resources (new)");
    expect(dot).toBeInTheDocument();
    expect(dot?.nextElementSibling).toBe(link.lastElementChild);
    expect(link.lastElementChild?.tagName.toLowerCase()).toBe("svg");
  });

  it("marks More when a link in the sheet is marked, with the dot on its icon", () => {
    // arrange, act
    renderClientShell({ links: markedResourcesLinks });

    // assert
    const more = screen.getByRole("button", { name: markedName("More") });
    const dot = queryAttentionDot(more);

    expect(more).toHaveTextContent("More (new)");
    expect(dot).toBeInTheDocument();
    expect(dot?.parentElement).not.toBe(more);
    expect(dot?.parentElement).toBe(more.querySelector("svg")?.parentElement);
  });

  it("marks a tab whose link is marked, and leaves More unmarked", () => {
    // arrange, act
    renderClientShell({
      links: markedProfileLinks,
      tabs: markedProfileLinks.slice(0, 5),
    });

    // assert
    const tabBar = screen.getByRole("navigation", {
      name: "Client portal tabs",
    });
    const tab = within(tabBar).getByRole("link", {
      name: markedName("Profile"),
    });
    const dot = queryAttentionDot(tab);

    expect(tab).toHaveTextContent("Profile (new)");
    expect(dot?.parentElement).toBe(tab.querySelector("svg")?.parentElement);
    expect(getMoreButton()).toBeInTheDocument();
    expect(queryAttentionDot(getMoreButton())).toBeNull();
  });

  it("draws no dot and keeps every name plain when nothing is marked", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell();

    // act
    const sheet = await openMoreSheet(user);

    // assert
    expect(queryAttentionDot(document.body)).toBeNull();
    expect(
      within(sheet).getByRole("link", { name: "Messages" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { hidden: true, name: "More" }),
    ).toBeInTheDocument();
  });

  it("has no obvious axe violations with a marked link and the sheet open", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderClientShell({ links: markedResourcesLinks });
    await openMoreSheet(user, markedName("More"));

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });
});

describe("PortalShell tab navigation accessibility", () => {
  it("has no obvious axe violations with the sheet closed", async () => {
    // arrange
    const { baseElement } = renderClientShell();

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("has no obvious axe violations with the sheet open", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderClientShell();
    await openMoreSheet(user);

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });
});

const countedCheckInsLinks: readonly PortalNavigationLink[] = clientLinks.map(
  (link) => (link.label === "Check-ins" ? { ...link, count: 2 } : link),
);

const countedCycleLinks: readonly PortalNavigationLink[] = clientLinks.map(
  (link) => (link.label === "Cycle" ? { ...link, count: 1 } : link),
);

function countedName(label: string, count: number) {
  return new RegExp(`^${label} ?\\(${count} waiting on you\\)$`);
}

function queryNavigationCount(container: ParentNode) {
  return container.querySelector<HTMLElement>(
    '[data-parity="navigation-count"]',
  );
}

describe("PortalShell counted navigation link", () => {
  it("names a counted sidebar link with its count and draws the count badge after the label", () => {
    // arrange, act
    renderClientShell({ links: countedCheckInsLinks });

    // assert
    const link = getSidebarLink(countedName("Check-ins", 2));
    const badge = queryNavigationCount(link);

    expect(badge).toHaveTextContent("2");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(badge).toHaveClass(
      "ml-auto",
      "size-5",
      "rounded-full",
      "bg-status-pending",
      "text-micro",
      "font-bold",
      "text-text-inverted",
    );
    expect(link.lastElementChild).toBe(badge);
  });

  it("names a counted link in the coach's drawer with its count and draws the badge", async () => {
    // arrange
    const user = userEvent.setup();
    renderShell({
      links: [portalLinks[0], { ...portalLinks[1], count: 3 }],
    });

    // act
    const menu = await openMobileMenu(user);

    // assert
    const link = within(menu).getByRole("link", {
      name: countedName("Clients", 3),
    });

    expect(queryNavigationCount(link)).toHaveTextContent("3");
    expect(
      queryNavigationCount(
        within(menu).getByRole("link", { name: "Dashboard" }),
      ),
    ).toBeNull();
  });

  it("draws a counted tab's badge on the corner of its icon and leaves More unmarked", () => {
    // arrange, act
    renderClientShell({
      links: countedCheckInsLinks,
      tabs: countedCheckInsLinks.slice(0, 5),
    });

    // assert
    const tabBar = screen.getByRole("navigation", {
      name: "Client portal tabs",
    });
    const tab = within(tabBar).getByRole("link", {
      name: countedName("Check-ins", 2),
    });
    const badge = queryNavigationCount(tab);

    expect(badge).toHaveTextContent("2");
    expect(badge).toHaveClass("absolute", "ring-2", "ring-surface-base");
    expect(badge?.parentElement).toBe(tab.querySelector("svg")?.parentElement);
    expect(queryAttentionDot(tab)).toBeNull();
    expect(queryAttentionDot(getMoreButton())).toBeNull();
  });

  it("marks More when a counted link sits in the sheet and counts it there before the chevron", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell({ links: countedCycleLinks });

    // act
    const sheet = await openMoreSheet(user, markedName("More"));

    // assert
    const link = within(sheet).getByRole("link", {
      name: countedName("Cycle", 1),
    });
    const badge = queryNavigationCount(link);

    expect(badge).toHaveTextContent("1");
    expect(badge?.nextElementSibling).toBe(link.lastElementChild);
    expect(link.lastElementChild?.tagName.toLowerCase()).toBe("svg");
  });

  it("draws no badge and keeps the name plain when the count is zero", () => {
    // arrange, act
    renderClientShell({
      links: clientLinks.map((link) =>
        link.label === "Check-ins" ? { ...link, count: 0 } : link,
      ),
    });

    // assert
    const link = getSidebarLink(/^Check-ins$/);

    expect(queryNavigationCount(document.body)).toBeNull();
    expect(link).toHaveTextContent(/^Check-ins$/);
  });
});

const nextCheckInWidget = (
  <section aria-label="Next check-in">
    <Link to="/client/checkins">Manage check-ins</Link>
  </section>
);

function follows(element: Element, earlier: Element) {
  return Boolean(
    earlier.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

describe("PortalShell widget slots", () => {
  it("places the sidebar widget below the sidebar navigation, outside its landmark", () => {
    // arrange, act
    renderClientShell({ widget: nextCheckInWidget });

    // assert
    const sidebar = screen.getByRole("complementary", {
      name: "Client portal sidebar",
    });
    const navigation = within(sidebar).getByRole("navigation", {
      name: "Client portal navigation",
    });
    const widget = within(sidebar).getByRole("region", {
      name: "Next check-in",
    });

    expect(navigation).not.toContainElement(widget);
    expect(follows(widget, navigation)).toBe(true);
    expect(widget.parentElement).toHaveAttribute(
      "data-parity",
      "sidebar-widget",
    );
  });

  it("places the sheet widget between the sheet navigation and its footer, outside the navigation landmark", async () => {
    // arrange
    const user = userEvent.setup();
    renderClientShell({ widget: nextCheckInWidget });

    // act
    const sheet = await openMoreSheet(user);

    // assert
    const navigation = within(sheet).getByRole("navigation", {
      name: "Client portal more",
    });
    const widget = within(sheet).getByRole("region", {
      name: "Next check-in",
    });
    const signOut = within(sheet).getByRole("button", { name: "Sign out" });

    expect(navigation).not.toContainElement(widget);
    expect(follows(widget, navigation)).toBe(true);
    expect(follows(signOut, widget)).toBe(true);
    expect(widget.parentElement).toHaveAttribute("data-parity", "sheet-widget");
  });

  it("leaves no widget space in the sidebar or the sheet when none is given", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderClientShell();

    // act
    await openMoreSheet(user);

    // assert
    expect(
      baseElement.querySelector('[data-parity="sidebar-widget"]'),
    ).toBeNull();
    expect(
      baseElement.querySelector('[data-parity="sheet-widget"]'),
    ).toBeNull();
  });

  it("has no obvious axe violations with a widget in the sidebar and the open sheet", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderClientShell({ widget: nextCheckInWidget });
    await openMoreSheet(user);

    // act
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });
});
