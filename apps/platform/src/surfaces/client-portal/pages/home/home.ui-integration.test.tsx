// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import { createRoutesStub, Outlet } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { CheckInFormFactsView } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import type { ProgramStatus } from "~/bounded-contexts/sales/subscriptions/public/program-status";
import type { ClientShellPresentation } from "~/surfaces/client-portal/shell/client-identity-presentation";
import { viewerIsIn } from "~test-support/program-reader";

import ClientHomeRoute, { type loader } from "./home";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type ClientDashboardLoad = Awaited<ReturnType<typeof loader>>;

const NOTHING_DUE: ClientDashboardLoad = {
  checkInForm: { state: "no-form" },
  detailsRequest: null,
  dueLine: null,
  programState: "awaiting",
  programStatus: null,
};

const ANA: ClientShellPresentation = {
  displayName: "Ana Popescu",
  greeting: "Welcome back, Ana.",
};

const SUBMITTED: ProgramStatus = {
  kind: "submitted",
  submittedAt: "2026-10-01T09:00:00.000Z",
  workStartsOn: null,
  startNowUntil: null,
};

function renderDashboard(
  presentation: ClientShellPresentation,
  loaded: ClientDashboardLoad = NOTHING_DUE,
) {
  const RoutesStub = createRoutesStub([
    {
      children: [
        {
          Component: ClientHomeRoute,
          index: true,
          loader: () => loaded,
        },
      ],
      Component: () => <Outlet context={presentation} />,
      path: "/client",
    },
  ]);

  return render(<RoutesStub initialEntries={["/client"]} />);
}

function comesBefore(first: Element, second: Element): boolean {
  return Boolean(
    first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

describe("client dashboard", () => {
  it("welcomes the client back by her first name", async () => {
    // arrange, act
    renderDashboard({
      displayName: "Ana Popescu",
      greeting: "Welcome back, Ana.",
    });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Welcome back, Ana.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Here is your daily snapshot and current focus."),
    ).toBeInTheDocument();
  });

  it("welcomes an account with no client record without a name", async () => {
    // arrange, act
    renderDashboard({ displayName: "Client", greeting: "Welcome back." });

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back." }),
    ).toBeInTheDocument();
  });

  it("shows no program status card before she has submitted her onboarding", async () => {
    // arrange
    const presentation = {
      displayName: "Ana Popescu",
      greeting: "Welcome back, Ana.",
    };

    // act
    renderDashboard(presentation);
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(
      screen.queryByRole("region", { name: "Your onboarding" }),
    ).not.toBeInTheDocument();
  });

  it("shows her the program status card once she has sent her onboarding", async () => {
    // arrange
    const presentation = {
      displayName: "Ana Popescu",
      greeting: "Welcome back, Ana.",
    };
    const programStatus: ProgramStatus = {
      kind: "submitted",
      submittedAt: "2026-10-01T09:00:00.000Z",
      workStartsOn: null,
      startNowUntil: null,
    };

    // act
    renderDashboard(presentation, { ...NOTHING_DUE, programStatus });
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(
      screen.getByRole("region", { name: "Your onboarding" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sent to your coach")).toBeInTheDocument();
  });

  it("shows her what her coach asked and a way to answer while details are outstanding", async () => {
    // arrange
    const presentation = {
      displayName: "Ana Popescu",
      greeting: "Welcome back, Ana.",
    };
    const programStatus: ProgramStatus = {
      kind: "needs-details",
      submittedAt: "2026-10-01T09:00:00.000Z",
      workStartsOn: null,
      startNowUntil: null,
    };

    // act
    renderDashboard(presentation, {
      ...NOTHING_DUE,
      detailsRequest: { note: "Which day suits you best now?" },
      programStatus,
    });
    await screen.findByRole("heading", { level: 1 });

    // assert
    const card = screen.getByRole("region", { name: "Your onboarding" });

    expect(
      within(card).getByText("Your coach needs a few more details"),
    ).toBeInTheDocument();
    expect(
      within(card).getByText("Which day suits you best now?"),
    ).toBeInTheDocument();
    expect(
      within(card).getByRole("link", { name: "Answer now" }),
    ).toHaveAttribute("href", "/client/onboarding?answer=1");
  });

  it("tells her when her weekly weigh-in is due and leads to her profile", async () => {
    // arrange, act
    renderDashboard(ANA, {
      ...NOTHING_DUE,
      dueLine: "weigh-in",
      programStatus: SUBMITTED,
    });
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(
      screen.getByRole("link", { name: "Your weekly weigh-in is due" }),
    ).toHaveAttribute("href", "/client/profile");
  });

  it("tells her when her measurements and photos are due", async () => {
    // arrange, act
    renderDashboard(ANA, {
      ...NOTHING_DUE,
      dueLine: "measurements",
      programStatus: SUBMITTED,
    });
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(
      screen.getByRole("link", {
        name: "Time for your measurements and photos",
      }),
    ).toHaveAttribute("href", "/client/profile");
    expect(
      screen.queryByRole("link", { name: "Your weekly weigh-in is due" }),
    ).not.toBeInTheDocument();
  });

  it("shows no measurements line while nothing is due", async () => {
    // arrange, act
    renderDashboard(ANA, { ...NOTHING_DUE, programStatus: SUBMITTED });
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(
      screen.queryByRole("link", { name: /weigh-in|measurements/ }),
    ).not.toBeInTheDocument();
  });

  describe("a due check-in form", () => {
    const FORM_DUE_LINE = "Your check-in form is due";
    const FORM_DUE: CheckInFormFactsView = {
      state: "form",
      now: "2026-12-18T12:00:00.000Z",
      dayOne: "2026-12-04T12:00:00.000Z",
      nextWeeklyCall: null,
      sentForms: [],
    };
    const PUBLISHED: ClientDashboardLoad = {
      ...NOTHING_DUE,
      programState: "published",
    };

    it("is said below her program and leads to the form", async () => {
      // arrange
      viewerIsIn("Europe/Bucharest");

      // act
      renderDashboard(ANA, { ...PUBLISHED, checkInForm: FORM_DUE });
      await screen.findByRole("heading", { level: 1 });

      // assert
      const line = screen.getByRole("link", { name: FORM_DUE_LINE });
      expect(line).toHaveAttribute("href", "/client/program/check-in-form");
      expect(
        comesBefore(screen.getByRole("region", { name: "Your program" }), line),
      ).toBe(true);
    });

    it("comes before her measurements line", async () => {
      // arrange
      viewerIsIn("Europe/Bucharest");

      // act
      renderDashboard(ANA, {
        ...PUBLISHED,
        checkInForm: FORM_DUE,
        dueLine: "weigh-in",
      });
      await screen.findByRole("heading", { level: 1 });

      // assert
      expect(
        comesBefore(
          screen.getByRole("link", { name: FORM_DUE_LINE }),
          screen.getByRole("link", { name: "Your weekly weigh-in is due" }),
        ),
      ).toBe(true);
    });

    it.each([
      {
        standing: "on the 13th day",
        checkInForm: { ...FORM_DUE, now: "2026-12-17T12:00:00.000Z" },
      },
      {
        standing: "15 days after her last form while her turn is taken",
        checkInForm: {
          ...FORM_DUE,
          now: "2026-12-29T12:00:00.000Z",
          nextWeeklyCall: {
            id: "call-a",
            startsAt: "2026-12-30T08:00:00.000Z",
          },
          sentForms: [
            {
              weeklyCallId: "call-a",
              planWeek: 2,
              sentAt: "2026-12-14T10:00:00.000Z",
            },
          ],
        },
      },
      {
        standing: "while she has no form",
        checkInForm: { state: "no-form" as const },
      },
    ])("is not said $standing", async ({ checkInForm }) => {
      // arrange
      viewerIsIn("Europe/Bucharest");

      // act
      renderDashboard(ANA, { ...PUBLISHED, checkInForm });
      await screen.findByRole("heading", { level: 1 });

      // assert
      expect(
        screen.queryByRole("link", { name: FORM_DUE_LINE }),
      ).not.toBeInTheDocument();
    });
  });

  it.each([
    { standing: "approved", programStatus: { ...SUBMITTED, kind: "approved" } },
    {
      standing: "needing details",
      programStatus: { ...SUBMITTED, kind: "needs-details" },
    },
    { standing: "unknown", programStatus: null },
  ] as const)(
    "leads her to her program instead of the status card once it is published, whatever her status: $standing",
    async ({ programStatus }) => {
      // arrange, act
      renderDashboard(ANA, {
        ...NOTHING_DUE,
        programState: "published",
        programStatus,
      });
      await screen.findByRole("heading", { level: 1 });

      // assert
      const card = screen.getByRole("region", { name: "Your program" });
      expect(
        within(card).getByText("Your program is ready"),
      ).toBeInTheDocument();
      expect(
        within(card).getByRole("link", { name: "See my program" }),
      ).toHaveAttribute("href", "/client/program");
      expect(
        screen.queryByRole("region", { name: "Your onboarding" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Answer now" }),
      ).not.toBeInTheDocument();
    },
  );

  it("shows no ready card while her program is still awaited", async () => {
    // arrange, act
    renderDashboard(ANA, { ...NOTHING_DUE, programStatus: SUBMITTED });
    await screen.findByRole("heading", { level: 1 });

    // assert
    expect(screen.queryByText("Your program is ready")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "See my program" }),
    ).not.toBeInTheDocument();
  });
});
