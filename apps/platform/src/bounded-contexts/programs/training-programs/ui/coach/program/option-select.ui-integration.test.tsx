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

beforeEach(() => {
  stubBrowserApis();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderActivity({ disabled }: { disabled?: boolean } = {}) {
  const onChange = vi.fn();
  render(
    <OptionSelect
      disabled={disabled}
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
});
