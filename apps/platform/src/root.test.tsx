// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { toast } from "~/shared/design-system/toast";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  createMemoryRouter,
  data,
  createRoutesStub,
  Outlet,
  RouterProvider,
  useNavigate,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { configureAxe } from "vitest-axe";

import { COACH_PORTAL_ROUTE_SEGMENT } from "~/bounded-contexts/access/public/paths";

import { ErrorBoundary, Layout, meta, shouldRevalidate } from "./root";

const axe = configureAxe({
  rules: {
    "color-contrast": { enabled: false },
  },
});

// `isRouteErrorResponse` duck-types rather than checking a class, so a plain
// object stands in for the thrown response React Router builds internally.
function routeErrorResponse(status: number, statusText: string) {
  return { data: null, internal: true, status, statusText };
}

function renderRouteWithRootErrorBoundary(options: {
  initialEntry: string;
  loader?: () => never;
}) {
  const router = createMemoryRouter(
    [
      {
        children: [
          { element: <p>Home</p>, index: true, loader: options.loader },
        ],
        ErrorBoundary,
        path: "/",
      },
    ],
    { initialEntries: [options.initialEntry] },
  );

  return render(<RouterProvider router={router} />);
}

function renderLayoutAt(pathname: string) {
  const RoutesStub = createRoutesStub([
    {
      Component: () => (
        <Layout>
          <p>Page</p>
        </Layout>
      ),
      path: "*",
    },
  ]);

  return render(<RoutesStub initialEntries={[pathname]} />);
}

function renderLayoutInCoachRoutesAt(pathname: string) {
  const RoutesStub = createRoutesStub([
    {
      children: [
        {
          children: [{ Component: () => <p>Page</p>, path: "settings" }],
          handle: { portal: COACH_PORTAL_ROUTE_SEGMENT },
        },
        { Component: () => <p>Page</p>, path: "check-ins/:checkInId/join" },
      ],
      Component: () => (
        <Layout>
          <Outlet />
        </Layout>
      ),
      path: `/${COACH_PORTAL_ROUTE_SEGMENT}`,
    },
  ]);

  return render(<RoutesStub initialEntries={[pathname]} />);
}

function renderCoachShellThroughRootLayout(pageRoute: {
  ErrorBoundary?: ComponentType;
  loader: () => never;
}) {
  const RoutesStub = createRoutesStub([
    {
      children: [
        {
          children: [
            { Component: () => <p>Page</p>, index: true, ...pageRoute },
          ],
          handle: { portal: COACH_PORTAL_ROUTE_SEGMENT },
        },
      ],
      Component: () => (
        <Layout>
          <Outlet />
        </Layout>
      ),
      ErrorBoundary: () => (
        <Layout>
          <ErrorBoundary />
        </Layout>
      ),
      path: `/${COACH_PORTAL_ROUTE_SEGMENT}`,
    },
  ]);

  return render(
    <RoutesStub initialEntries={[`/${COACH_PORTAL_ROUTE_SEGMENT}`]} />,
  );
}

function SendingPage() {
  const navigate = useNavigate();

  return (
    <button
      onClick={() => {
        toast.error("The front photo could not be processed.");
        void navigate("/client");
      }}
      type="button"
    >
      Send to coach
    </button>
  );
}

function renderLayoutAcrossNavigation() {
  const RoutesStub = createRoutesStub([
    {
      children: [
        { Component: SendingPage, path: "/client/onboarding" },
        { Component: () => <p>Dashboard</p>, path: "/client" },
      ],
      Component: () => (
        <Layout>
          <Outlet />
        </Layout>
      ),
    },
  ]);

  return render(<RoutesStub initialEntries={["/client/onboarding"]} />);
}

function viewportContent() {
  return document
    .querySelector('meta[name="viewport"]')
    ?.getAttribute("content");
}

function readUiStylesheet() {
  return readFileSync(
    resolve(import.meta.dirname, "shared/design-system/styles.css"),
    "utf8",
  );
}

afterEach(() => {
  cleanup();
});

describe("root Layout", () => {
  it("marks the document with the coach portal on a page inside the coach shell", () => {
    // arrange
    const coachPage = "/coach/settings";

    // act
    renderLayoutInCoachRoutesAt(coachPage);

    // assert
    expect(screen.getByText("Page")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute(
      "data-portal",
      COACH_PORTAL_ROUTE_SEGMENT,
    );
  });

  it("leaves the document unmarked on a coach page outside the coach shell", () => {
    // arrange
    const joinPage = "/coach/check-ins/check-in-1/join";

    // act
    renderLayoutInCoachRoutesAt(joinPage);

    // assert
    expect(screen.getByText("Page")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-portal");
  });

  it("leaves the document unmarked when a portal denial replaces the coach shell", async () => {
    // arrange
    const deniedByThePortalGuard = () => {
      throw Response.json({ recovery: "client-portal" }, { status: 403 });
    };

    // act
    renderCoachShellThroughRootLayout({ loader: deniedByThePortalGuard });

    // assert
    expect(
      await screen.findByRole("link", { name: "Back to your portal" }),
    ).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-portal");
  });

  it("keeps the coach portal mark when a page inside the coach shell shows its own error", async () => {
    // arrange
    const failingLoader = () => {
      throw new Response("Service Unavailable", { status: 503 });
    };

    // act
    renderCoachShellThroughRootLayout({
      ErrorBoundary: () => <p>Page failed</p>,
      loader: failingLoader,
    });

    // assert
    expect(await screen.findByText("Page failed")).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute(
      "data-portal",
      COACH_PORTAL_ROUTE_SEGMENT,
    );
  });

  it("leaves the document unmarked on a public page", () => {
    // arrange
    const publicPage = "/store";

    // act
    renderLayoutAt(publicPage);

    // assert
    expect(screen.getByText("Page")).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-portal");
  });

  it("lets the client portal draw under the phone's notch and home indicator", () => {
    // arrange
    const clientPage = "/client";

    // act
    renderLayoutAt(clientPage);

    // assert
    expect(viewportContent()).toBe(
      "width=device-width, initial-scale=1, viewport-fit=cover",
    );
  });

  it.each(["/coach", "/store"])(
    "keeps the default viewport on %s",
    (pathname) => {
      // arrange, act
      renderLayoutAt(pathname);

      // assert
      expect(viewportContent()).toBe("width=device-width, initial-scale=1");
    },
  );

  it("keeps a toast raised as one page hands over to the next on screen after the navigation", async () => {
    // arrange
    const user = userEvent.setup();
    renderLayoutAcrossNavigation();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Send to coach" }),
    );

    // assert
    expect(await screen.findByText("Dashboard")).toBeInTheDocument();
    expect(
      await screen.findByText("The front photo could not be processed."),
    ).toBeInTheDocument();
  });

  it("finds the coach colour scope in the stylesheet under the same segment", () => {
    // arrange
    const stylesheet = readUiStylesheet();

    // act
    const coachScope = stylesheet.includes(
      `[data-portal="${COACH_PORTAL_ROUTE_SEGMENT}"] {`,
    );

    // assert
    expect(coachScope).toBe(true);
  });
});

describe("root ErrorBoundary", () => {
  it("tells a visitor on an unknown URL that the page is missing and links home", async () => {
    // arrange
    const unknownUrl = "/no-such-page";

    // act
    const { baseElement } = renderRouteWithRootErrorBoundary({
      initialEntry: unknownUrl,
    });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Error 404")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to home/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("main", { name: /\S/ })).toBeInTheDocument();
    expect((await axe(baseElement)).violations).toEqual([]);
  });

  it.each([
    [
      "store",
      "This part of Evoa is for coaching clients and their coach. Your account doesn't have access to it.",
      "Back to the Store",
      "/store",
    ],
    [
      "client-portal",
      "This is the coach's side of Evoa. Your plan, check-ins and messages are in your portal.",
      "Back to your portal",
      "/client",
    ],
    [
      "coach-portal",
      "This is the client portal. Your clients, plans and check-ins are in the coach portal.",
      "Back to the coach portal",
      "/coach",
    ],
  ] as const)(
    "answers a portal denial recovering to %s with that surface's copy and destination",
    async (recovery, description, actionLabel, destination) => {
      // arrange
      const deniedByAPortalGuard = () => {
        throw Response.json({ recovery }, { status: 403 });
      };

      // act
      renderRouteWithRootErrorBoundary({
        initialEntry: "/",
        loader: deniedByAPortalGuard,
      });

      // assert
      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "You don't have access to this page",
        }),
      ).toBeInTheDocument();
      expect(screen.getByText("Error 403")).toBeInTheDocument();
      expect(screen.getByText(description)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: actionLabel })).toHaveAttribute(
        "href",
        destination,
      );
    },
  );

  it("sends a denial that names no recovery surface back to the Store", async () => {
    // arrange
    const deniedWithoutRecoveryData = () => {
      throw new Response(null, { status: 403 });
    };

    // act
    renderRouteWithRootErrorBoundary({
      initialEntry: "/",
      loader: deniedWithoutRecoveryData,
    });

    // assert
    expect(
      await screen.findByRole("link", { name: "Back to the Store" }),
    ).toHaveAttribute("href", "/store");
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument();
  });

  it("keeps a server failure distinct from a missing page", async () => {
    // arrange
    const failingLoader = () => {
      throw new Response("Service Unavailable", { status: 503 });
    };

    // act
    renderRouteWithRootErrorBoundary({
      initialEntry: "/",
      loader: failingLoader,
    });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Something went wrong",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Error 503")).toBeInTheDocument();
    expect(screen.queryByText("Page not found")).not.toBeInTheDocument();
  });

  it("still offers a way back when the failure is not a response at all", async () => {
    // arrange
    const failingLoader = () => {
      throw new Error("Kaboom");
    };

    // act
    renderRouteWithRootErrorBoundary({
      initialEntry: "/",
      loader: failingLoader,
    });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Something went wrong",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Unexpected error")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /back to home/i }),
    ).toBeInTheDocument();
  });

  it("shows the coming-soon placeholder when the gate hands over its marker", async () => {
    // arrange
    const heldBackByTheGate = () => {
      throw data({ comingSoon: true }, { status: 200 });
    };

    // act
    renderRouteWithRootErrorBoundary({
      initialEntry: "/",
      loader: heldBackByTheGate,
    });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Evoa is almost here.",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(
      screen.getByRole("main", { name: "Coming soon" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Coming soon", { selector: "p" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Strength, nutrition, and cycle-aware coaching. The full site opens soon.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      document.querySelector('[data-parity="brand-mark"]'),
    ).toHaveAttribute("aria-hidden", "true");
  });

  it("passes the placeholder an accessibility check", async () => {
    // arrange
    const heldBackByTheGate = () => {
      throw data({ comingSoon: true }, { status: 200 });
    };
    const { container } = renderRouteWithRootErrorBoundary({
      initialEntry: "/",
      loader: heldBackByTheGate,
    });
    await screen.findByRole("heading", { level: 1 });

    // act
    const results = await axe(container);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("keeps a thrown 200 that is not the marker from showing the placeholder", async () => {
    // arrange
    const unrelated = () => {
      throw data({ other: true }, { status: 200 });
    };

    // act
    renderRouteWithRootErrorBoundary({ initialEntry: "/", loader: unrelated });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Something went wrong",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Evoa is almost here.")).not.toBeInTheDocument();
  });
});

describe("root shouldRevalidate", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-app-base-path");
  });

  it.each([
    { from: "/", situation: "a navigation to another page", to: "/pricing" },
    {
      from: "/pricing",
      situation: "a navigation back to the landing page",
      to: "/",
    },
    {
      from: "/",
      situation: "a change of only the query on the landing page",
      to: "/?ref=footer",
    },
    {
      from: "/pricing",
      situation: "a same-URL load of another page",
      to: "/pricing",
    },
  ])("reads the root again on $situation", ({ from, to }) => {
    // arrange
    const args = revalidationArgs({ from, to });

    // act
    const readsRoot = shouldRevalidate(args);

    // assert
    expect(readsRoot).toBe(true);
  });

  it("reads the root again after a submission on the landing page", () => {
    // arrange
    const args = revalidationArgs({ formMethod: "POST", from: "/", to: "/" });

    // act
    const readsRoot = shouldRevalidate(args);

    // assert
    expect(readsRoot).toBe(true);
  });

  it("reads the root again on a same-URL load of another page served under a base path", () => {
    // arrange
    document.documentElement.setAttribute(
      "data-app-base-path",
      "/eli-coach-platform",
    );
    const args = revalidationArgs({
      from: "/eli-coach-platform/pricing",
      to: "/eli-coach-platform/pricing",
    });

    // act
    const readsRoot = shouldRevalidate(args);

    // assert
    expect(readsRoot).toBe(true);
  });

  it("leaves the root out when React Router itself declines", () => {
    // arrange
    const args = {
      ...revalidationArgs({ from: "/", to: "/pricing" }),
      defaultShouldRevalidate: false,
    };

    // act
    const readsRoot = shouldRevalidate(args);

    // assert
    expect(readsRoot).toBe(false);
  });

  it.each([
    { basePath: "/", landingUrl: "/" },
    { basePath: "/eli-coach-platform", landingUrl: "/eli-coach-platform" },
    { basePath: "/eli-coach-platform", landingUrl: "/eli-coach-platform/" },
  ])(
    "leaves the root out of a same-URL load of the landing page at $landingUrl",
    ({ basePath, landingUrl }) => {
      // arrange
      document.documentElement.setAttribute("data-app-base-path", basePath);
      const args = revalidationArgs({ from: landingUrl, to: landingUrl });

      // act
      const readsRoot = shouldRevalidate(args);

      // assert
      expect(readsRoot).toBe(false);
    },
  );

  it("still shows the root error page when the first load of the landing page fails", async () => {
    // arrange
    const router = createMemoryRouter(
      [
        {
          children: [{ element: <p>Home</p>, index: true }],
          ErrorBoundary,
          loader: () => {
            throw new Response("Service Unavailable", { status: 503 });
          },
          path: "/",
          shouldRevalidate,
        },
      ],
      { initialEntries: ["/"] },
    );

    // act
    render(<RouterProvider router={router} />);

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Something went wrong",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Home")).not.toBeInTheDocument();
  });
});

// In framework mode React Router offers every navigation and every successful
// submission to the root as a revalidation.
function revalidationArgs(options: {
  formMethod?: "POST";
  from: string;
  to: string;
}): ShouldRevalidateFunctionArgs {
  return {
    currentParams: {},
    currentUrl: new URL(options.from, "https://evoa.test"),
    defaultShouldRevalidate: true,
    formMethod: options.formMethod,
    nextParams: {},
    nextUrl: new URL(options.to, "https://evoa.test"),
  };
}

describe("root meta", () => {
  it("titles the placeholder and keeps it out of search results", () => {
    // arrange
    const marker = {
      data: { comingSoon: true },
      internal: true,
      status: 200,
      statusText: "",
    };

    // act
    const descriptors = meta({ error: marker } as Parameters<typeof meta>[0]);

    // assert
    expect(descriptors).toEqual([
      { title: "Evoa — Coming soon" },
      { name: "robots", content: "noindex" },
    ]);
  });
  it("titles a missing page as such rather than leaving the app's default title", () => {
    // arrange
    const notFound = routeErrorResponse(404, "Not Found");

    // act
    const descriptors = meta({ error: notFound } as Parameters<typeof meta>[0]);

    // assert
    expect(descriptors).toContainEqual({
      title: "Page Not Found | Evoa",
    });
  });

  it("titles a portal denial as such rather than as a generic failure", () => {
    // arrange
    const denied = routeErrorResponse(403, "Forbidden");

    // act
    const descriptors = meta({ error: denied } as Parameters<typeof meta>[0]);

    // assert
    expect(descriptors).toContainEqual({
      title: "Access denied | Evoa",
    });
  });

  it("titles a server failure without claiming the page is missing", () => {
    // arrange
    const serverError = routeErrorResponse(500, "Internal Server Error");

    // act
    const descriptors = meta({ error: serverError } as Parameters<
      typeof meta
    >[0]);

    // assert
    expect(descriptors).toContainEqual({
      title: "Something Went Wrong | Evoa",
    });
  });

  it("keeps the app title when nothing has failed", () => {
    // arrange
    const noError = undefined;

    // act
    const descriptors = meta({ error: noError } as Parameters<typeof meta>[0]);

    // assert
    expect(descriptors).toContainEqual({ title: "Evoa" });
  });
});
