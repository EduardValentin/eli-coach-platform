// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { stubBrowserApis } from "~test-support/program-session-harness";

import { OptionSelect } from "./option-select";

const ACTIVITIES = [
  { value: "light", label: "Lightly active" },
  { value: "moderate", label: "Moderately active" },
] as const;

const QUARTER_HOURS = Array.from({ length: 96 }, (_, quarter) => {
  const hours = String(Math.floor(quarter / 4)).padStart(2, "0");
  const minutes = String((quarter % 4) * 15).padStart(2, "0");
  const time = `${hours}:${minutes}`;

  return { value: time, label: time };
});

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderActivity({
  disabled,
  invalid,
}: { disabled?: boolean; invalid?: true } = {}) {
  const onChange = vi.fn();
  render(
    <OptionSelect
      disabled={disabled}
      invalid={invalid}
      label="Activity"
      onChange={onChange}
      options={ACTIVITIES}
      placeholder="Choose activity"
      value={null}
    />,
  );

  return {
    onChange,
    trigger: screen.getByRole("combobox", { name: "Activity" }),
    user: userEvent.setup(),
  };
}

describe("OptionSelect", () => {
  it("shows its placeholder while nothing is chosen", () => {
    // arrange, act
    const { trigger } = renderActivity();

    // assert
    expect(trigger).toHaveTextContent("Choose activity");
    expect(trigger).toHaveAttribute("data-placeholder");
  });

  it("reports the first choice once", async () => {
    // arrange
    const { onChange, trigger, user } = renderActivity();

    // act
    trigger.focus();
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("option", { name: "Moderately active" }));

    // assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith("moderate");
  });

  it("does not open while disabled", async () => {
    // arrange
    const { trigger, user } = renderActivity({ disabled: true });

    // act
    await user.tab();
    await user.keyboard("{Enter}");

    // assert
    expect(trigger).toBeDisabled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("marks the select invalid", () => {
    // arrange, act
    const { trigger } = renderActivity({ invalid: true });

    // assert
    expect(trigger).toHaveAttribute("aria-invalid", "true");
  });

  it("says nothing of validity while the select has no problem", () => {
    // arrange, act
    const { trigger } = renderActivity();

    // assert
    expect(trigger).not.toHaveAttribute("aria-invalid");
  });

  it("opens a short list at the chosen option", async () => {
    // arrange
    const user = userEvent.setup();
    render(
      <OptionSelect
        label="Time"
        listHeight="short"
        onChange={vi.fn()}
        options={QUARTER_HOURS}
        value="16:30"
      />,
    );

    // act
    screen.getByRole("combobox", { name: "Time" }).focus();
    await user.keyboard("{Enter}");

    // assert
    const chosen = screen.getByRole("option", { name: "16:30" });
    expect(screen.getAllByRole("option")).toHaveLength(96);
    expect(chosen).toHaveAttribute("aria-selected", "true");
    expect(chosen).toHaveFocus();
  });
});
