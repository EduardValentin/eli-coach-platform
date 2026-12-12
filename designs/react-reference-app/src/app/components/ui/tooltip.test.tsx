import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const FADING_OUT =
  "[data-slot=tooltip-content] { animation-name: tooltip-in; } [data-slot=tooltip-content][data-state=closed] { animation-name: tooltip-out; }";

function animateTooltipOut() {
  const sheet = document.createElement("style");
  sheet.textContent = FADING_OUT;
  document.head.append(sheet);
}

afterEach(() => {
  document.head.querySelectorAll("style").forEach((sheet) => {
    if (sheet.textContent === FADING_OUT) sheet.remove();
  });
});

describe("Tooltip", () => {
  it("shows again when focus comes back while it is still fading out", async () => {
    // arrange
    animateTooltipOut();
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Weight" />
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Reorder</button>
          </TooltipTrigger>
          <TooltipContent>Drag to reorder</TooltipContent>
        </Tooltip>
      </>,
    );
    await user.tab();
    await user.tab();
    await screen.findByRole("tooltip");
    await user.tab({ shift: true });

    // act
    await user.tab();

    // assert
    expect(screen.getByRole("button", { name: "Reorder" })).toHaveAttribute("data-state", "instant-open");
  });
});
