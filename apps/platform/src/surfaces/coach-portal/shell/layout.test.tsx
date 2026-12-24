// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { createRoutesStub } from "react-router";

import type { NotificationBellReply } from "~/bounded-contexts/clients/notifications/public/notifications";

import CoachLayoutRoute, { meta } from "./layout";
import type { CoachNavigationCounts } from "./navigation-links";

const CHECK_IN_ID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

const FORM_ID = "2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f";

const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";

const EMPTY_BELL: NotificationBellReply = {
  notifications: [],
  unreadCount: 0,
  checkedAt: "2026-10-15T12:00:00.000Z",
};

const REQUEST_BELL: NotificationBellReply = {
  notifications: [
    {
      id: "1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e",
      kind: "check-in.requested",
      facts: {
        checkInId: CHECK_IN_ID,
        startsAt: "2026-10-16T15:00:00.000Z",
        clientName: "Jane Doe",
      },
      arrivedAt: "2026-10-15T11:00:00.000Z",
      unread: true,
    },
  ],
  unreadCount: 1,
  checkedAt: "2026-10-15T12:00:00.000Z",
};

const FORM_SENT_BELL: NotificationBellReply = {
  notifications: [
    {
      id: "3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a",
      kind: "check-in-form.sent",
      facts: {
        formId: FORM_ID,
        clientId: CLIENT_ID,
        clientName: "Maria Ionescu",
        pain: "reported",
      },
      arrivedAt: "2026-10-15T11:00:00.000Z",
      unread: true,
    },
  ],
  unreadCount: 1,
  checkedAt: "2026-10-15T12:00:00.000Z",
};

afterEach(() => {
  cleanup();
});

function renderCoachLayout(
  entry = "/coach",
  counts: CoachNavigationCounts = { checkInsAwaiting: 0 },
  bell: NotificationBellReply = EMPTY_BELL,
) {
  const RoutesStub = createRoutesStub([
    {
      children: [
        { Component: () => <p>Dashboard page</p>, index: true },
        { Component: () => <h1>Clients</h1>, path: "clients/*" },
        { Component: () => <h1>Exercises</h1>, path: "training/*" },
        { Component: () => <h1>Nutrition</h1>, path: "nutrition/*" },
        { Component: () => <h1>Check-ins</h1>, path: "checkins" },
        {
          Component: () => <h1>Assessment calls</h1>,
          path: "assessment-calls",
        },
        { Component: () => <h1>Promo sign-ups</h1>, path: "promos" },
      ],
      Component: CoachLayoutRoute,
      loader: () => ({ ...counts, bell }),
      path: "/coach",
    },
  ]);

  return render(<RoutesStub initialEntries={[entry]} />);
}

async function findNavigation() {
  return screen.findByRole("navigation", { name: "Coach portal navigation" });
}

describe("CoachLayoutRoute", () => {
  it("renders the Evoa coach shell with labeled navigation landmarks", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Coach portal sidebar",
    });

    expect(within(sidebar).getByText("Evoa")).toBeInTheDocument();
    expect(within(sidebar).getByTestId("brand-wordmark")).toHaveTextContent(
      /^Evoa$/,
    );
    expect(within(sidebar).getByText("Coach Portal")).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Coach portal navigation" }),
    ).toBeInTheDocument();
  });

  it("names the mobile top bar for the coach portal", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    expect(
      await screen.findByRole("banner", { name: "Coach portal top bar" }),
    ).toBeInTheDocument();
  });

  it("opens the coach portal's mobile navigation from the top bar", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout();

    // act
    await user.click(await screen.findByRole("button", { name: "Open menu" }));

    // assert
    expect(
      await screen.findByRole("dialog", {
        name: "Coach portal mobile navigation",
      }),
    ).toBeInTheDocument();
  });

  it("shows the coach pages that exist, Dashboard first, Training right after it and Nutrition right after Training", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    const navigation = await findNavigation();
    const links = within(navigation).getAllByRole("link");

    expect(
      links.map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Dashboard", "/coach"],
      ["Training", "/coach/training"],
      ["Nutrition", "/coach/nutrition"],
      ["Clients", "/coach/clients"],
      ["Check-ins", "/coach/checkins"],
      ["Assessment calls", "/coach/assessment-calls"],
      ["Promos", "/coach/promos"],
      ["Settings", "/coach/settings"],
    ]);
  });

  it("counts the check-ins waiting for her answer on the Check-ins entry", async () => {
    // arrange, act
    renderCoachLayout("/coach", { checkInsAwaiting: 3 });

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", {
        name: "Check-ins (3 waiting on you)",
      }),
    ).toHaveAttribute("href", "/coach/checkins");
  });

  it("shows no count on the Check-ins entry while nothing waits for her answer", async () => {
    // arrange, act
    renderCoachLayout("/coach", { checkInsAwaiting: 0 });

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Check-ins" }),
    ).toHaveTextContent(/^Check-ins$/);
    expect(screen.queryByText(/waiting on you/)).not.toBeInTheDocument();
  });

  it("counts the check-ins waiting for her answer in the mobile navigation", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout("/coach", { checkInsAwaiting: 1 });

    // act
    await user.click(await screen.findByRole("button", { name: "Open menu" }));

    // assert
    const menu = await screen.findByRole("dialog", {
      name: "Coach portal mobile navigation",
    });

    expect(
      within(menu).getByRole("link", { name: "Check-ins (1 waiting on you)" }),
    ).toBeInTheDocument();
  });

  it("marks the clients entry as the page being read on a client's page", async () => {
    // arrange, act
    renderCoachLayout("/coach/clients/4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11");

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Clients" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("opens the exercise library from the Training entry in the mobile navigation", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout();
    await user.click(await screen.findByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", {
      name: "Coach portal mobile navigation",
    });

    // act
    await user.click(within(menu).getByRole("link", { name: "Training" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Exercises" }),
    ).toBeInTheDocument();
  });

  it("keeps the Training entry marked while she edits an exercise", async () => {
    // arrange, act
    renderCoachLayout(
      "/coach/training/exercises/4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
    );

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Training" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("opens the food library from the Nutrition entry in the mobile navigation", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout();
    await user.click(await screen.findByRole("button", { name: "Open menu" }));
    const menu = await screen.findByRole("dialog", {
      name: "Coach portal mobile navigation",
    });

    // act
    await user.click(within(menu).getByRole("link", { name: "Nutrition" }));

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nutrition" }),
    ).toBeInTheDocument();
  });

  it("keeps the Nutrition entry marked while she edits a food", async () => {
    // arrange, act
    renderCoachLayout(
      "/coach/nutrition/foods/4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
    );

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Nutrition" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks the check-ins entry as the page being read", async () => {
    // arrange, act
    renderCoachLayout("/coach/checkins");

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Check-ins" }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("marks the assessment calls entry as the page being read", async () => {
    // arrange, act
    renderCoachLayout("/coach/assessment-calls");

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Assessment calls" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(navigation).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("marks the promos entry as the page being read", async () => {
    // arrange, act
    renderCoachLayout("/coach/promos");

    // assert
    const navigation = await findNavigation();

    expect(
      within(navigation).getByRole("link", { name: "Promos" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(navigation).getByRole("link", { name: "Dashboard" }),
    ).not.toHaveAttribute("aria-current");
  });

  it("keeps the brand block non-navigating until a coach profile page exists", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    await screen.findByRole("complementary", { name: "Coach portal sidebar" });
    const wordmarks = screen.getAllByTestId("brand-wordmark");

    expect(wordmarks).toHaveLength(2);
    wordmarks.forEach((wordmark) => expect(wordmark.closest("a")).toBeNull());
    expect(screen.getAllByText("Coach Portal")).toHaveLength(2);
  });

  it("keeps a compact initial in the top bar for when enlarged text leaves no room for the full logo", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    const topBar = await screen.findByRole("banner", {
      name: "Coach portal top bar",
    });
    expect(within(topBar).getByTestId("brand-initial")).toHaveAccessibleName(
      "Evoa",
    );
    expect(within(topBar).getByTestId("brand-wordmark")).toBeInTheDocument();
  });

  it("carries her notification bell in the sidebar and the top bar, named for what waits unread", async () => {
    // arrange, act
    renderCoachLayout("/coach", { checkInsAwaiting: 0 }, REQUEST_BELL);

    // assert
    const sidebar = await screen.findByRole("complementary", {
      name: "Coach portal sidebar",
    });
    const topBar = screen.getByRole("banner", { name: "Coach portal top bar" });
    expect(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    ).toBeInTheDocument();
    expect(
      within(topBar).getByRole("button", { name: "Notifications, 1 unread" }),
    ).toBeInTheDocument();
  });

  it("words a check-in notification for her and opens the check-in it names", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout("/coach", { checkInsAwaiting: 0 }, REQUEST_BELL);
    const sidebar = await screen.findByRole("complementary", {
      name: "Coach portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const row = within(bell).getByRole("link");
    expect(row).toHaveTextContent("Check-in requested");
    expect(row).toHaveTextContent(/Jane Doe asked for a check-in on /);
    expect(row).toHaveAttribute(
      "href",
      `/coach/checkins?checkin=${CHECK_IN_ID}`,
    );
  });

  it("words a sent check-in form for her and opens the form it names", async () => {
    // arrange
    const user = userEvent.setup();
    renderCoachLayout("/coach", { checkInsAwaiting: 0 }, FORM_SENT_BELL);
    const sidebar = await screen.findByRole("complementary", {
      name: "Coach portal sidebar",
    });

    // act
    await user.click(
      within(sidebar).getByRole("button", { name: "Notifications, 1 unread" }),
    );

    // assert
    const bell = await screen.findByRole("dialog", { name: "Notifications" });
    const row = within(bell).getByRole("link");
    expect(row).toHaveTextContent("Check-in form sent, pain reported");
    expect(row).toHaveTextContent("Maria Ionescu sent her check-in form.");
    expect(row).toHaveAttribute(
      "href",
      `/coach/clients/${CLIENT_ID}/check-in-forms/${FORM_ID}`,
    );
  });

  it("names her bell plainly while nothing is unread", async () => {
    // arrange, act
    renderCoachLayout();

    // assert
    await findNavigation();
    expect(
      screen.getAllByRole("button", { name: "Notifications" }),
    ).toHaveLength(2);
  });

  it("titles the document for the Evoa coach portal without referencing a manifest", () => {
    // arrange, act
    const descriptors = meta({} as never);

    // assert
    expect(descriptors).toContainEqual({ title: "Coach Portal | Evoa" });
  });
});
