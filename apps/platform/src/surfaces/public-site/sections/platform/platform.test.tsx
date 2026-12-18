// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PublicPlatform } from "./platform";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderPlatform() {
  return render(<PublicPlatform />);
}

function getCloudButtons(name: string) {
  return screen.getAllByRole("button", { name });
}

function expectCloudPressed(name: string, expectedPressed: boolean) {
  expect(
    getCloudButtons(name).every(
      (button) =>
        button.getAttribute("aria-pressed") === String(expectedPressed),
    ),
  ).toBe(true);
}

describe("PublicPlatform", () => {
  it("renders the platform section header, cloud controls, and default workout phone view", () => {
    // arrange
    // act
    renderPlatform();

    // assert
    expect(
      screen.queryByText("Your fitness, in one app"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Open your phone. See your plan.",
      }),
    ).toBeInTheDocument();

    expectCloudPressed("Personalized workouts", true);
    expectCloudPressed("Nutrition planner", false);
    expectCloudPressed("Chat with your coach", false);
    expectCloudPressed("Cycle tracking", false);
    expect(
      screen.getAllByRole("group", { name: "App capabilities" }),
    ).toHaveLength(2);
    expect(screen.getByText("Week 3 · Day 2")).toBeInTheDocument();
    expect(screen.getByText("Lower Strength")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Lower Strength" }),
    ).not.toBeInTheDocument();
  });

  it("swaps the active phone view when a cloud is selected", async () => {
    // arrange
    const user = userEvent.setup();

    renderPlatform();

    // act
    await user.click(getCloudButtons("Nutrition planner")[0]);

    // assert
    expectCloudPressed("Nutrition planner", true);
    expect(await screen.findByText("My nutrition")).toBeInTheDocument();
    expect(screen.getByText("1,800")).toBeInTheDocument();
    expect(screen.queryByText("BMR 1,420")).not.toBeInTheDocument();
    expect(screen.queryByText("Recipes this week")).not.toBeInTheDocument();
    expect(screen.queryByText("Lower Strength")).not.toBeInTheDocument();

    // act
    await user.click(getCloudButtons("Chat with your coach")[0]);

    // assert
    expectCloudPressed("Chat with your coach", true);
    expect(await screen.findByText("Evoa")).toBeInTheDocument();
    expect(
      screen.getByText("How did Tuesday's session feel?"),
    ).toBeInTheDocument();
    expect(screen.getByText("Check-in proposed")).toBeInTheDocument();

    // act
    await user.click(getCloudButtons("Cycle tracking")[0]);

    // assert
    expectCloudPressed("Cycle tracking", true);
    expect(await screen.findByText("Day 14 · Cycle")).toBeInTheDocument();
    expect(screen.getByText("Ovulatory phase")).toBeInTheDocument();
    expect(screen.getByText("Day 1–5")).toBeInTheDocument();
    expect(screen.getByText("Day 6–13")).toBeInTheDocument();
    expect(screen.getByText("Day 14–16")).toBeInTheDocument();
    expect(screen.getByText("Day 17–28")).toBeInTheDocument();
  });

  it("leaves the page where it is on first render, even when React replays its effects", () => {
    // arrange
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    // act
    render(
      <StrictMode>
        <PublicPlatform />
      </StrictMode>,
    );

    // assert
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("brings the chosen capability into view when one is selected", async () => {
    // arrange
    const user = userEvent.setup();
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    render(
      <StrictMode>
        <PublicPlatform />
      </StrictMode>,
    );

    // act
    await user.click(getCloudButtons("Nutrition planner")[0]);

    // assert
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("keeps phone proposal actions visual instead of interactive", async () => {
    // arrange
    const user = userEvent.setup();

    renderPlatform();

    // act
    await user.click(getCloudButtons("Chat with your coach")[0]);

    // assert
    const proposal = (await screen.findByText("Fri 9:00 AM · 20 min")).closest(
      "section",
    );

    expect(proposal).not.toBeNull();
    expect(
      within(proposal as HTMLElement).queryByRole("button", {
        name: "Approve",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(proposal as HTMLElement).getByText("Approve"),
    ).toBeInTheDocument();
    expect(
      within(proposal as HTMLElement).getByText("Reschedule"),
    ).toBeInTheDocument();
  });

  it("moves to the next capability when the phone is swiped left", () => {
    // arrange
    renderPlatform();
    const phone = screen.getByTestId("app-preview-phone");

    // act
    fireEvent.touchStart(phone, { touches: [{ clientX: 200, clientY: 100 }] });
    fireEvent.touchEnd(phone, {
      changedTouches: [{ clientX: 120, clientY: 104 }],
    });

    // assert
    expectCloudPressed("Nutrition planner", true);
  });
});
