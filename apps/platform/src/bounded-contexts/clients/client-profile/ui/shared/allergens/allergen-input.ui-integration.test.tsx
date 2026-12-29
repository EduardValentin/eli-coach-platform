// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, useState, type Ref } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { AllergenInput } from "./allergen-input";

afterEach(() => {
  cleanup();
});

function AllergenField({
  entry,
  ownEntries,
}: {
  entry?: Ref<HTMLInputElement>;
  ownEntries: "allowed" | "refused";
}) {
  const [names, setNames] = useState<string[]>([]);

  return (
    <>
      <span id="allergens-label">Allergens</span>
      <AllergenInput
        aria-labelledby="allergens-label"
        onChange={setNames}
        ownEntries={ownEntries}
        ref={entry}
        value={names}
      />
    </>
  );
}

function allergensField() {
  return screen.getByRole("combobox", { name: "Allergens" });
}

function suggestions(): string[] {
  const list = screen.queryByRole("listbox", { name: "Allergen suggestions" });

  return list
    ? within(list)
        .getAllByRole("option")
        .map((option) => option.textContent)
    : [];
}

function chosenAllergens(): string[] {
  const list = screen.queryByRole("list", { name: "Chosen allergens" });

  return list
    ? within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    : [];
}

describe("AllergenInput", () => {
  it("finds an allergen by a related word and offers no own entry beside it", async () => {
    // arrange
    const user = userEvent.setup();
    render(<AllergenField ownEntries="allowed" />);

    // act
    await user.type(allergensField(), "shellfish");

    // assert
    expect(suggestions()).toEqual(["Crustaceans", "Molluscs"]);
  });

  it("takes her own words when no allergen matches them", async () => {
    // arrange
    const user = userEvent.setup();
    render(<AllergenField ownEntries="allowed" />);

    // act
    await user.type(allergensField(), "shrimp{Enter}kiwi{Enter}");

    // assert
    expect(chosenAllergens()).toEqual(["Crustaceans", "kiwi"]);
  });

  it("keeps to the list where own entries are refused", async () => {
    // arrange
    const user = userEvent.setup();
    render(<AllergenField ownEntries="refused" />);

    // act
    await user.type(allergensField(), "kiwi");
    const offered = suggestions();
    await user.keyboard("{Enter}");

    // assert
    expect(offered).toEqual([]);
    expect(chosenAllergens()).toEqual([]);
    expect(allergensField()).toHaveValue("kiwi");
  });

  it.each([
    { ownEntries: "allowed", longest: 200 },
    { ownEntries: "refused", longest: 40 },
  ] as const)(
    "takes text of up to $longest characters where own entries are $ownEntries",
    ({ ownEntries, longest }) => {
      // arrange, act
      render(<AllergenField ownEntries={ownEntries} />);

      // assert
      expect(allergensField()).toHaveAttribute("maxlength", String(longest));
    },
  );

  it("asks to search allergens and hands its text input to the form", () => {
    // arrange
    const entry = createRef<HTMLInputElement>();

    // act
    render(<AllergenField entry={entry} ownEntries="allowed" />);

    // assert
    expect(allergensField()).toHaveAttribute("placeholder", "Search allergens");
    expect(entry.current).toBe(allergensField());
  });
});
