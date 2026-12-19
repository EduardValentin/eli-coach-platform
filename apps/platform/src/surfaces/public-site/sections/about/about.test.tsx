// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";

import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

import { PublicAbout } from "./about";

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

function renderWaitlistAbout() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <PublicAbout
            waitlist={presentWaitlist({
              reducedPricingPlaces: { remaining: 10, total: 10 },
              enabled: true,
              offer: activeOffer,
            })}
          />
        ),
        path: "/",
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

function renderNormalAbout() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <PublicAbout
            waitlist={presentWaitlist({
              reducedPricingPlaces: { remaining: 10, total: 10 },
              enabled: false,
              offer: activeOffer,
            })}
          />
        ),
        path: "/",
      },
    ],
    { initialEntries: ["/"] },
  );

  return render(<RouterProvider router={router} />);
}

afterEach(() => {
  cleanup();
});

describe("PublicAbout", () => {
  it("renders the waitlist-mode about layout", () => {
    // arrange
    // act
    renderWaitlistAbout();

    // assert
    expect(
      screen.getAllByRole("heading", { level: 2, name: /\S/ }),
    ).toHaveLength(1);
    expect(
      screen.queryByText("Strength & nutrition for women"),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /\S/ })).toHaveLength(1);
    const credentials = screen.getByRole("list", { name: /\S/ });

    expect(within(credentials).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /\S/ })).toHaveLength(4);
    expect(screen.getByText("Send message…")).toBeInTheDocument();
    const links = screen.getAllByRole("link", { name: /\S/ });

    expect(
      links.filter((link) => link.getAttribute("href") === BOOK_PATH),
    ).toHaveLength(0);
    expect(
      links.filter((link) => link.getAttribute("href") === "/pricing"),
    ).toHaveLength(0);
  });

  it("shows the coach cut-out with its alt text and intrinsic size, alone inside its circle", () => {
    // arrange
    // act
    renderWaitlistAbout();

    // assert
    const portrait = screen.getByRole("img", {
      name: "Eli, personal trainer and nutritionist for women",
    });
    expect(portrait).toHaveAttribute("width", "467");
    expect(portrait).toHaveAttribute("height", "880");
    expect(portrait.parentElement?.tagName).toBe("FIGURE");
    expect(portrait.parentElement?.children).toHaveLength(1);
  });

  it("leaves the picture out, with no broken image, when the file fails to load", () => {
    // arrange
    renderWaitlistAbout();
    const portrait = screen.getByRole("img", {
      name: "Eli, personal trainer and nutritionist for women",
    });
    const figure = portrait.parentElement as HTMLElement;

    // act
    fireEvent.error(portrait);

    // assert
    expect(screen.queryByRole("img", { name: /\S/ })).not.toBeInTheDocument();
    expect(figure).toBeInTheDocument();
  });

  it("renders normal-mode CTAs with internal routes", () => {
    // arrange
    // act
    renderNormalAbout();

    // assert
    const links = screen.getAllByRole("link", { name: /\S/ });

    expect(
      links.filter((link) => link.getAttribute("href") === BOOK_PATH),
    ).toHaveLength(1);
    expect(
      links.filter((link) => link.getAttribute("href") === "/pricing"),
    ).toHaveLength(1);
  });
});
