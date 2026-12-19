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
import { MotionConfig } from "motion/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";

// The mobile-auth-controls tests below render the real AuthNavActions inside
// the mobile overlay to prove the integration (labels, hrefs, focus trap,
// close-on-activate), not a stand-in. AuthNavActions renders Clerk's
// SignInButton/SignOutButton, which clone their child and wire an onClick
// into a live Clerk instance (see @clerk/react-router) — this nav-shell test
// has no reason to stand up a real ClerkProvider, so the mock renders the
// child directly instead.
vi.mock("@clerk/react-router", () => ({
  SignInButton: ({ children }: PropsWithChildren) => children,
  SignOutButton: ({ children }: PropsWithChildren) => children,
}));

import { AuthNavActions } from "~/bounded-contexts/access/accounts/ui/public/auth-nav-actions";

import { PublicNavigation } from "./public-navigation";

type TestUser = ReturnType<typeof userEvent.setup>;

const publicNavigationLinks = [
  { href: "/", label: "Home" },
  { href: "/store", label: "Store" },
  { href: "/pricing", label: "Pricing" },
] as const;

const nodesAddedOutsideReact: HTMLElement[] = [];

afterEach(() => {
  cleanup();
  while (nodesAddedOutsideReact.length > 0) {
    nodesAddedOutsideReact.pop()?.remove();
  }
  setScrollY(0);
});

// A link the overlay covers. Registered for teardown here rather than removed
// inline, so a failing assertion cannot leak it into the tests that follow.
function appendLinkBehindOverlay() {
  const link = document.createElement("a");
  link.href = "/behind";
  link.textContent = "Behind the overlay";
  document.body.append(link);
  nodesAddedOutsideReact.push(link);
}

function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    value,
  });
}

function renderPublicNavigation(options: {
  actions?: ReactNode;
  mobileActions?: ReactNode;
  scrollBehavior?: "hero-overlay" | "solid";
  variant?: "waitlist" | "normal";
}) {
  render(
    <MotionConfig reducedMotion="always">
      <MemoryRouter>
        <PublicNavigation
          actions={() => options.actions}
          links={publicNavigationLinks}
          mobileActions={options.mobileActions}
          scrollBehavior={options.scrollBehavior ?? "hero-overlay"}
          variant={options.variant ?? "waitlist"}
        />
      </MemoryRouter>
    </MotionConfig>,
  );
}

function renderClientMobileAuthActions() {
  return (
    <AuthNavActions
      placement="mobile-menu"
      session={{
        kind: "authenticated",
        portalDestination: { href: "/client", label: "Client Portal" },
      }}
      storePath="/store"
    />
  );
}

// The separator before the actions is a pseudo-element on this row, hidden by
// the `empty:hidden` variant. `:empty` matches only when the row holds no nodes
// at all, so these tests pin that precondition: a stray whitespace expression
// between actions would strand a rule with nothing after it.
function queryNavigationActionsRow() {
  return document.querySelector('[class*="empty:hidden"]');
}

async function openMobileMenuWithKeyboard(user: TestUser) {
  const openMenuButton = screen.getByRole("button", { name: "Open menu" });

  openMenuButton.focus();
  await user.keyboard("{Enter}");
}

async function openMobileMenuWithPointer(user: TestUser) {
  await user.click(screen.getByRole("button", { name: "Open menu" }));
}

describe("PublicNavigation", () => {
  it("leaves the actions row free of nodes when every action renders nothing", () => {
    // arrange
    const EmptyAction = () => null;

    // act
    renderPublicNavigation({ actions: <EmptyAction />, variant: "normal" });

    // assert
    const actionsRow = queryNavigationActionsRow();
    expect(actionsRow).not.toBeNull();
    expect(actionsRow?.childNodes).toHaveLength(0);
  });

  it("fills the actions row once an action renders", () => {
    // arrange
    const PresentAction = () => <button type="button">Cart</button>;

    // act
    renderPublicNavigation({ actions: <PresentAction />, variant: "normal" });

    // assert
    const actionsRow = queryNavigationActionsRow();
    expect(actionsRow?.childNodes.length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Cart" })).toBeInTheDocument();
  });

  it("keeps the free store visible in waitlist mode without unrelated product controls", () => {
    // arrange
    const navigationOptions = { variant: "waitlist" } as const;

    // act
    renderPublicNavigation(navigationOptions);

    // assert
    expect(screen.getByRole("link", { name: "Evoa" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      within(screen.getByRole("link", { name: "Evoa" })).getByTestId(
        "brand-wordmark",
      ),
    ).toBeInTheDocument();
    expect(document.querySelector('[data-testid="brand-mark"]')).toBeNull();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute(
      "href",
      "/pricing",
    );
    expect(screen.getByRole("link", { name: "Store" })).toHaveAttribute(
      "href",
      "/store",
    );
    expect(
      screen.queryByRole("button", { name: /cart/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /portal/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /sign/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Open menu" }),
    ).toBeInTheDocument();
  });

  it("shows public links without cart, portal, or auth controls in normal mode", () => {
    // arrange
    const navigationOptions = { variant: "normal" } as const;

    // act
    renderPublicNavigation(navigationOptions);

    // assert
    expect(screen.getByRole("link", { name: "Evoa" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Store" })).toHaveAttribute(
      "href",
      "/store",
    );
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute(
      "href",
      "/pricing",
    );
    expect(
      screen.queryByRole("button", { name: /cart/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /portal/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /sign/i }),
    ).not.toBeInTheDocument();
  });

  it("moves focus into the open menu and back to the toggle on close", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });
    const openMenuButton = screen.getByRole("button", { name: "Open menu" });

    // act
    await openMobileMenuWithPointer(user);
    const focusedAfterOpen = document.activeElement;
    await user.keyboard("{Escape}");

    // assert
    expect(focusedAfterOpen).toHaveAccessibleName("Home");
    await waitFor(() => {
      expect(
        screen.queryByRole("navigation", {
          name: "Public site menu",
        }),
      ).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(openMenuButton).toHaveFocus();
    });
  });

  it("closes when the viewport crosses the desktop breakpoint", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });
    const menuTrigger = screen.getByRole("button", { name: "Open menu" });
    await openMobileMenuWithPointer(user);

    // act
    menuTrigger.style.display = "none";
    window.dispatchEvent(new Event("resize"));

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("navigation", {
          name: "Public site menu",
        }),
      ).not.toBeInTheDocument();
    });
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
  });

  it("keeps tabbing inside the header and the open menu", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });
    appendLinkBehindOverlay();

    // act
    await openMobileMenuWithPointer(user);
    const reached: (string | null)[] = [];
    for (let step = 0; step < 12; step += 1) {
      await user.tab();
      reached.push(document.activeElement?.textContent ?? null);
    }

    // assert
    expect(reached).not.toContain("Behind the overlay");
  });

  it("closes before running a header action from the dialog", async () => {
    // arrange
    const user = userEvent.setup();
    const runCartAction = vi.fn();
    renderPublicNavigation({
      actions: (
        <button onClick={runCartAction} type="button">
          Cart
        </button>
      ),
      variant: "normal",
    });
    await openMobileMenuWithPointer(user);

    // act
    await user.click(screen.getByRole("button", { name: "Cart" }));

    // assert
    expect(runCartAction).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", {
          name: "Mobile public site navigation",
        }),
      ).not.toBeInTheDocument();
    });
  });

  it("opens the mobile menu through the keyboard-operable button", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });

    // act
    await openMobileMenuWithKeyboard(user);

    // assert
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Public site menu",
    });
    const closeMenuButton = screen.getByRole("button", { name: "Close menu" });

    expect(
      screen.getByRole("dialog", {
        name: "Mobile public site navigation",
      }),
    ).toBeInTheDocument();
    expect(closeMenuButton).toHaveAttribute("aria-expanded", "true");
    expect(
      within(mobileNavigation).getByRole("link", { name: "Store" }),
    ).toHaveAttribute("href", "/store");
    expect(document.body).toHaveStyle({ overflow: "hidden" });
  });

  it("keeps authentication suppressed in the waitlist mobile menu", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "waitlist" });

    // act
    await openMobileMenuWithKeyboard(user);

    // assert
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Public site menu",
    });

    expect(
      within(mobileNavigation).queryByRole("link", { name: "Sign In" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobileNavigation).getByRole("link", { name: "Store" }),
    ).toHaveAttribute("href", "/store");
  });

  it("closes the mobile menu through the keyboard-operable button", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });
    await openMobileMenuWithKeyboard(user);

    // act
    await user.keyboard("{Enter}");

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("navigation", {
          name: "Public site menu",
        }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
  });

  it("dismisses the mobile menu on link click", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({ variant: "normal" });
    await openMobileMenuWithPointer(user);

    const storeLink = within(
      screen.getByRole("navigation", {
        name: "Public site menu",
      }),
    ).getByRole("link", { name: "Store" });

    // act
    await user.click(storeLink);

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("navigation", {
          name: "Public site menu",
        }),
      ).not.toBeInTheDocument();
    });
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
  });

  it("shows every menu link and Sign In at once when motion is reduced", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({
      mobileActions: (
        <AuthNavActions
          placement="mobile-menu"
          session={{ kind: "anonymous" }}
          storePath="/store"
        />
      ),
      variant: "normal",
    });

    // act
    await openMobileMenuWithPointer(user);

    // assert
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Public site menu",
    });

    for (const link of within(mobileNavigation).getAllByRole("link")) {
      expect(link).toBeVisible();
    }
    expect(
      within(mobileNavigation).getByRole("button", { name: "Sign In" }),
    ).toBeVisible();
  });

  it("uses the transparent hero appearance before the scroll threshold is crossed", () => {
    // arrange
    setScrollY(0);

    // act
    renderPublicNavigation({
      scrollBehavior: "hero-overlay",
      variant: "normal",
    });

    // assert
    expect(screen.getByRole("banner")).toHaveAttribute(
      "data-appearance",
      "transparent",
    );
  });

  it("uses the solid hero appearance after the scroll threshold is crossed", async () => {
    // arrange
    setScrollY(0);
    renderPublicNavigation({
      scrollBehavior: "hero-overlay",
      variant: "normal",
    });
    const header = screen.getByRole("banner");

    // act
    setScrollY(51);
    window.dispatchEvent(new Event("scroll"));

    // assert
    await waitFor(() => {
      expect(header).toHaveAttribute("data-appearance", "solid");
    });
  });

  it("uses the solid appearance immediately for non-hero routes", () => {
    // arrange
    const navigationOptions = {
      scrollBehavior: "solid",
      variant: "normal",
    } as const;

    // act
    renderPublicNavigation(navigationOptions);

    // assert
    expect(screen.getByRole("banner")).toHaveAttribute(
      "data-appearance",
      "solid",
    );
  });
});

describe("PublicNavigation mobile auth controls", () => {
  it("renders the mobile-menu placement's auth controls with correct labels and targets once the overlay opens", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({
      mobileActions: renderClientMobileAuthActions(),
      variant: "normal",
    });

    // act
    await openMobileMenuWithPointer(user);

    // assert
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Public site menu",
    });

    expect(
      within(mobileNavigation).getByRole("link", { name: "Client Portal" }),
    ).toHaveAttribute("href", "/client");
    expect(
      within(mobileNavigation).getByRole("button", { name: "Sign Out" }),
    ).toBeInTheDocument();
  });

  it("keeps the mobile auth controls inside the trapped tab cycle", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({
      mobileActions: renderClientMobileAuthActions(),
      variant: "normal",
    });
    appendLinkBehindOverlay();

    // act
    await openMobileMenuWithPointer(user);
    const reached: (string | null)[] = [];
    for (let step = 0; step < 14; step += 1) {
      await user.tab();
      reached.push(document.activeElement?.textContent ?? null);
    }

    // assert
    expect(reached).toContain("Client Portal");
    expect(reached).toContain("Sign Out");
    expect(reached).not.toContain("Behind the overlay");
  });

  it("closes the mobile menu when a mobile auth control is activated", async () => {
    // arrange
    const user = userEvent.setup();
    renderPublicNavigation({
      mobileActions: renderClientMobileAuthActions(),
      variant: "normal",
    });
    await openMobileMenuWithPointer(user);
    const mobileNavigation = screen.getByRole("navigation", {
      name: "Public site menu",
    });
    const signOutButton = within(mobileNavigation).getByRole("button", {
      name: "Sign Out",
    });

    // act
    await user.click(signOutButton);

    // assert
    await waitFor(() => {
      expect(
        screen.queryByRole("navigation", {
          name: "Public site menu",
        }),
      ).not.toBeInTheDocument();
    });
    expect(document.body).not.toHaveStyle({ overflow: "hidden" });
  });
});
