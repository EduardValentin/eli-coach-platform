// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentProps, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TagInput } from "./tag-input";

const VOCABULARY = ["Cycle", "Nutrition", "Tracking", "Training"];

const TAG_LENGTH_LIMIT = 30;

afterEach(() => {
  cleanup();
});

function TagField({
  initial = [],
  maxLength = TAG_LENGTH_LIMIT,
  vocabulary = VOCABULARY,
}: {
  initial?: string[];
  maxLength?: number;
  vocabulary?: string[];
}) {
  const [tags, setTags] = useState<string[]>(initial);

  return (
    <>
      <label htmlFor="tags">Tags</label>
      <TagInput
        id="tags"
        maxLength={maxLength}
        onChange={setTags}
        value={tags}
        vocabulary={vocabulary}
      />
    </>
  );
}

const ALLERGENS = ["Crustaceans", "Fish", "Milk", "Molluscs"];

const ALLERGEN_RELATED_WORDS = {
  Crustaceans: ["shrimp", "shellfish"],
  Milk: ["lactose", "cream"],
  Molluscs: ["squid", "shellfish"],
};

function ListOnlyField({
  initial = [],
  onChange,
  ...tagInput
}: { initial?: string[] } & Partial<ComponentProps<typeof TagInput>>) {
  const [tags, setTags] = useState<string[]>(initial);

  return (
    <>
      <label htmlFor="tags">Tags</label>
      <TagInput
        id="tags"
        maxLength={TAG_LENGTH_LIMIT}
        newTags="refused"
        relatedWords={ALLERGEN_RELATED_WORDS}
        vocabulary={ALLERGENS}
        {...tagInput}
        onChange={(next) => {
          setTags(next);
          onChange?.(next);
        }}
        value={tags}
      />
      <button type="button">Save</button>
    </>
  );
}

function tagsField() {
  return screen.getByRole("combobox", { name: "Tags" });
}

function pressOutsideTheField() {
  fireEvent.mouseDown(screen.getByRole("button", { name: "Save" }));
  fireEvent.blur(tagsField());
}

function endThePress() {
  fireEvent.mouseUp(screen.getByRole("button", { name: "Save" }));
}

async function nextTask() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function chosenTags(): string[] {
  const list = screen.queryByRole("list", { name: "Chosen tags" });
  if (!list) return [];

  return within(list)
    .getAllByRole("listitem")
    .map((item) => item.textContent ?? "");
}

function suggestionNames(): string[] {
  return within(screen.getByRole("listbox", { name: "Tag suggestions" }))
    .getAllByRole("option")
    .map((option) => option.textContent ?? "");
}

describe("TagInput suggestions", () => {
  it("suggests existing tags that contain the typed text, ignoring case and chosen tags", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField initial={["Training"]} />);

    // act
    await user.type(tagsField(), "TR");

    // assert
    expect(suggestionNames()).toEqual(["Tracking", "Nutrition", "Create “TR”"]);
  });

  it("offers no new tag when the text already names one in other casing", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);

    // act
    await user.type(tagsField(), "nutrition");

    // assert
    expect(suggestionNames()).toEqual(["Nutrition"]);
  });

  it("matches tags the same way whatever the device language", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField vocabulary={["İzmir"]} />);

    // act
    await user.type(tagsField(), "İzmir".toLowerCase());

    // assert
    expect(suggestionNames()).toEqual(["İzmir"]);
  });

  it("reports whether its suggestions are showing", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);

    // act
    await user.type(tagsField(), "cy");

    // assert
    expect(tagsField()).toHaveAttribute("aria-expanded", "true");
    expect(tagsField()).toHaveAttribute(
      "aria-controls",
      screen.getByRole("listbox", { name: "Tag suggestions" }).id,
    );
  });

  it("closes its suggestions on Escape without the key reaching an enclosing handler", async () => {
    // arrange
    const user = userEvent.setup();
    const dialogKeyDown = vi.fn();
    document.addEventListener("keydown", dialogKeyDown);
    render(<TagField />);
    await user.type(tagsField(), "cy");
    dialogKeyDown.mockClear();

    // act
    await user.keyboard("{Escape}");
    document.removeEventListener("keydown", dialogKeyDown);

    // assert
    expect(tagsField()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(dialogKeyDown).not.toHaveBeenCalled();
  });
});

describe("TagInput returned to with unfinished text", () => {
  async function renderWithUnfinishedTextLeft() {
    const user = userEvent.setup();
    render(<ListOnlyField />);
    await user.type(tagsField(), "mol");
    await user.tab();

    return user;
  }

  it("keeps the suggestions closed when focus returns, so they cover no message under the field", async () => {
    // arrange
    await renderWithUnfinishedTextLeft();

    // act
    act(() => tagsField().focus());

    // assert
    expect(tagsField()).toHaveFocus();
    expect(tagsField()).toHaveValue("mol");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it.each([
    { asks: "types on", key: "l" },
    { asks: "presses an arrow key", key: "{ArrowDown}" },
  ])("suggests again once she $asks", async ({ key }) => {
    // arrange
    const user = await renderWithUnfinishedTextLeft();
    act(() => tagsField().focus());

    // act
    await user.keyboard(key);

    // assert
    expect(suggestionNames()).toEqual(["Molluscs"]);
  });

  it("suggests again once she presses the field's frame", async () => {
    // arrange
    await renderWithUnfinishedTextLeft();

    // act
    fireEvent.mouseDown(screen.getByRole("presentation"));

    // assert
    expect(tagsField()).toHaveFocus();
    expect(suggestionNames()).toEqual(["Molluscs"]);
  });
});

describe("TagInput related words", () => {
  it("finds a tag by a related word in any casing and shows the tag's own name", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField />);

    // act
    await user.type(tagsField(), "SHRIMP");

    // assert
    expect(suggestionNames()).toEqual(["Crustaceans"]);
  });

  it.each([
    { suggested: ["Fish", "Crustaceans", "Molluscs"], typed: "fish" },
    { suggested: ["Crustaceans", "Milk"], typed: "cr" },
  ])(
    "lists a name that starts with “$typed” first, then a related word that starts with it, then the rest, each A to Z",
    async ({ suggested, typed }) => {
      // arrange
      const user = userEvent.setup();
      render(<ListOnlyField />);

      // act
      await user.type(tagsField(), typed);

      // assert
      expect(suggestionNames()).toEqual(suggested);
    },
  );

  it("does not suggest a chosen tag through its related word", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField initial={["Crustaceans"]} />);

    // act
    await user.type(tagsField(), "shellfish");

    // assert
    expect(suggestionNames()).toEqual(["Molluscs"]);
  });

  it("picks the tag found by a related word with Enter, empties the text and reports it empty", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextChange = vi.fn();
    render(<ListOnlyField onTextChange={onTextChange} />);

    // act
    await user.type(tagsField(), "SHRIMP{Enter}");

    // assert
    expect(chosenTags()).toEqual(["Crustaceans"]);
    expect(tagsField()).toHaveValue("");
    expect(onTextChange).toHaveBeenCalledWith("SHRIMP");
    expect(onTextChange).toHaveBeenLastCalledWith("");
  });

  it("still suggests a tag named like a built-in property when no related words are given", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField vocabulary={["constructor", "Cycle"]} />);

    // act
    await user.type(tagsField(), "c");

    // assert
    expect(suggestionNames()).toEqual(["constructor", "Cycle", "Create “c”"]);
  });
});

describe("TagInput keeping to its list", () => {
  it("offers nothing, and no new tag, for text that matches no tag", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField />);

    // act
    await user.type(tagsField(), "kiwi");

    // assert
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(tagsField()).toHaveAttribute("aria-expanded", "false");
  });

  it.each([
    { key: "{Enter}", named: "Enter" },
    { key: ",", named: "a comma" },
  ])(
    "refuses text that matches no tag on $named and keeps it in the field",
    async ({ key }) => {
      // arrange
      const user = userEvent.setup();
      const onTextRefused = vi.fn();
      render(<ListOnlyField onTextRefused={onTextRefused} />);

      // act
      await user.type(tagsField(), `kiwi${key}`);

      // assert
      expect(chosenTags()).toEqual([]);
      expect(tagsField()).toHaveValue("kiwi");
      expect(onTextRefused).toHaveBeenCalledTimes(1);
    },
  );

  it("picks the only tag with the typed related word when the field is left", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    render(<ListOnlyField onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "lactose");

    // act
    await user.tab();

    // assert
    expect(chosenTags()).toEqual(["Milk"]);
    expect(tagsField()).toHaveValue("");
    expect(onTextRefused).not.toHaveBeenCalled();
  });

  it.each([
    { reason: "is a related word of two tags", typed: "shellfish" },
    { reason: "is only part of a related word", typed: "shrim" },
    { reason: "matches no tag", typed: "kiwi" },
  ])(
    "picks nothing and refuses “$typed”, which $reason, when the field is left",
    async ({ typed }) => {
      // arrange
      const user = userEvent.setup();
      const onTextRefused = vi.fn();
      render(<ListOnlyField onTextRefused={onTextRefused} />);
      await user.type(tagsField(), typed);

      // act
      await user.tab();

      // assert
      expect(chosenTags()).toEqual([]);
      expect(tagsField()).toHaveValue(typed);
      expect(onTextRefused).toHaveBeenCalledTimes(1);
    },
  );

  it("empties text that names an already chosen tag by its related word, leaving the choice as it was", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    render(<ListOnlyField initial={["Milk"]} onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "cream");

    // act
    await user.tab();

    // assert
    expect(chosenTags()).toEqual(["Milk"]);
    expect(tagsField()).toHaveValue("");
    expect(onTextRefused).not.toHaveBeenCalled();
  });

  it("does not refuse text that is only spaces", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    render(<ListOnlyField onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "   ");

    // act
    await user.tab();

    // assert
    expect(chosenTags()).toEqual([]);
    expect(onTextRefused).not.toHaveBeenCalled();
  });
});

describe("TagInput left by a mouse press while keeping to its list", () => {
  it("picks the tag only after the press ends", async () => {
    // arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onTextRefused = vi.fn();
    render(<ListOnlyField onChange={onChange} onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "lactose");

    // act
    pressOutsideTheField();
    const settledDuringThePress =
      onChange.mock.calls.length + onTextRefused.mock.calls.length;
    endThePress();
    await nextTask();

    // assert
    expect(settledDuringThePress).toBe(0);
    expect(onChange.mock.calls).toEqual([[["Milk"]]]);
    expect(chosenTags()).toEqual(["Milk"]);
    expect(onTextRefused).not.toHaveBeenCalled();
  });

  it("refuses text that matches no tag only after the press ends", async () => {
    // arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onTextRefused = vi.fn();
    render(<ListOnlyField onChange={onChange} onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "kiwi");

    // act
    pressOutsideTheField();
    const settledDuringThePress =
      onChange.mock.calls.length + onTextRefused.mock.calls.length;
    endThePress();
    await nextTask();

    // assert
    expect(settledDuringThePress).toBe(0);
    expect(onTextRefused).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(tagsField()).toHaveValue("kiwi");
  });

  it("settles at once when the press is not one a click follows", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    render(<ListOnlyField onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "kiwi");

    // act
    fireEvent.mouseDown(screen.getByRole("button", { name: "Save" }), {
      button: 2,
    });
    fireEvent.blur(tagsField());

    // assert
    expect(onTextRefused).toHaveBeenCalledTimes(1);
  });

  it("settles nothing when it is removed while the press is still held", async () => {
    // arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onTextRefused = vi.fn();
    const { unmount } = render(
      <ListOnlyField onChange={onChange} onTextRefused={onTextRefused} />,
    );
    await user.type(tagsField(), "lactose");
    const outside = screen.getByRole("button", { name: "Save" });
    pressOutsideTheField();

    // act
    unmount();
    fireEvent.mouseUp(outside);
    await nextTask();

    // assert
    expect(onChange).not.toHaveBeenCalled();
    expect(onTextRefused).not.toHaveBeenCalled();
  });

  it("settles nothing when it is removed right after the press ends", async () => {
    // arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onTextRefused = vi.fn();
    const { unmount } = render(
      <ListOnlyField onChange={onChange} onTextRefused={onTextRefused} />,
    );
    await user.type(tagsField(), "kiwi");
    pressOutsideTheField();
    endThePress();

    // act
    unmount();
    await nextTask();

    // assert
    expect(onChange).not.toHaveBeenCalled();
    expect(onTextRefused).not.toHaveBeenCalled();
  });
});

describe("TagInput left by a mouse press while new tags are allowed", () => {
  it("picks the tag found by a related word during the press", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField newTags={undefined} />);
    await user.type(tagsField(), "lactose");

    // act
    pressOutsideTheField();

    // assert
    expect(chosenTags()).toEqual(["Milk"]);
  });

  it("adds text that matches no tag as a new tag during the press", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    render(<ListOnlyField newTags={undefined} onTextRefused={onTextRefused} />);
    await user.type(tagsField(), "kiwi");

    // act
    pressOutsideTheField();

    // assert
    expect(chosenTags()).toEqual(["kiwi"]);
    expect(onTextRefused).not.toHaveBeenCalled();
  });
});

describe("TagInput taking new tags only when nothing matches", () => {
  it("offers no new tag while the list matches the text", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField newTags="when-unmatched" />);

    // act
    await user.type(tagsField(), "lactose");

    // assert
    expect(suggestionNames()).toEqual(["Milk"]);
  });

  it("offers a new tag for text that matches nothing", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField newTags="when-unmatched" />);
    await user.type(tagsField(), "kiwi");
    const offered = suggestionNames();

    // act
    await user.keyboard("{Enter}");

    // assert
    expect(offered).toEqual(["Create “kiwi”"]);
    expect(chosenTags()).toEqual(["kiwi"]);
  });

  it.each([
    { reason: "is a related word of two tags", typed: "shellfish" },
    { reason: "is only part of a name", typed: "mol" },
  ])(
    "refuses “$typed”, which $reason, when the field is left",
    async ({ typed }) => {
      // arrange
      const user = userEvent.setup();
      const onTextRefused = vi.fn();
      render(
        <ListOnlyField
          newTags="when-unmatched"
          onTextRefused={onTextRefused}
        />,
      );
      await user.type(tagsField(), typed);

      // act
      await user.tab();

      // assert
      expect(onTextRefused).toHaveBeenCalledTimes(1);
      expect(tagsField()).toHaveValue(typed);
      expect(chosenTags()).toEqual([]);
    },
  );

  it.each([
    { reason: "is its related word", typed: "lactose" },
    { reason: "is only part of its name", typed: "mil" },
  ])(
    "offers no new tag for “$typed” when the tag it matches is already chosen and it $reason",
    async ({ typed }) => {
      // arrange
      const user = userEvent.setup();
      render(<ListOnlyField initial={["Milk"]} newTags="when-unmatched" />);
      await user.type(tagsField(), typed);
      const offered = screen.queryAllByRole("option");

      // act
      await user.keyboard("{Enter}");

      // assert
      expect(offered).toEqual([]);
      expect(chosenTags()).toEqual(["Milk"]);
    },
  );

  it("adds unmatched text before the click that leaves the field reaches its target", async () => {
    // arrange
    const user = userEvent.setup();
    const onChange = vi.fn();
    const chosenAtClick = vi.fn();
    render(
      <>
        <ListOnlyField newTags="when-unmatched" onChange={onChange} />
        <button onClick={() => chosenAtClick(chosenTags())} type="button">
          Continue
        </button>
      </>,
    );
    await user.type(tagsField(), "kiwi");

    // act
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await nextTask();

    // assert
    expect(chosenAtClick.mock.calls).toEqual([[["kiwi"]]]);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("refuses unsettled text only after that click has landed", async () => {
    // arrange
    const user = userEvent.setup();
    const onTextRefused = vi.fn();
    const refusalsAtClick = vi.fn();
    render(
      <>
        <ListOnlyField newTags="when-unmatched" onTextRefused={onTextRefused} />
        <button
          onClick={() => refusalsAtClick(onTextRefused.mock.calls.length)}
          type="button"
        >
          Continue
        </button>
      </>,
    );
    await user.type(tagsField(), "mol");

    // act
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await nextTask();

    // assert
    expect(refusalsAtClick.mock.calls).toEqual([[0]]);
    expect(onTextRefused).toHaveBeenCalledTimes(1);
  });

  it("adds unmatched text after a press that no click follows", async () => {
    // arrange
    const user = userEvent.setup();
    render(<ListOnlyField newTags="when-unmatched" />);
    await user.type(tagsField(), "kiwi");

    // act
    pressOutsideTheField();
    const chosenDuringThePress = chosenTags();
    endThePress();
    await nextTask();

    // assert
    expect(chosenDuringThePress).toEqual([]);
    expect(chosenTags()).toEqual(["kiwi"]);
  });
});

describe("TagInput choosing tags", () => {
  it("commits the existing tag with a comma when its name is typed in other casing", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);

    // act
    await user.type(tagsField(), "cycle,");

    // assert
    expect(chosenTags()).toEqual(["Cycle"]);
  });

  it("creates a new tag from the Create option", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);
    await user.type(tagsField(), "Mobility");

    // act
    await user.click(screen.getByRole("option", { name: "Create “Mobility”" }));

    // assert
    expect(chosenTags()).toEqual(["Mobility"]);
  });

  it("never holds the same tag twice", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField initial={["Training"]} />);

    // act
    await user.type(tagsField(), "training{Enter}");

    // assert
    expect(chosenTags()).toEqual(["Training"]);
  });

  it("picks the highlighted suggestion with the arrow keys and Enter", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);
    await user.type(tagsField(), "tr");

    // act
    await user.keyboard("{ArrowDown}{Enter}");

    // assert
    expect(chosenTags()).toEqual(["Training"]);
  });

  it("rings the highlighted suggestion inside its own box, so a keyboard user sees where Enter will act", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);
    await user.type(tagsField(), "tr");

    // act
    await user.keyboard("{ArrowDown}");

    // assert
    const highlighted = screen.getAllByRole("option", { selected: true });
    expect(highlighted).toHaveLength(1);
    expect(highlighted[0]).toHaveClass(
      "outline-2",
      "-outline-offset-2",
      "outline-focus-ring",
    );
    expect(
      screen.getAllByRole("option", { selected: false })[0],
    ).not.toHaveClass("outline-2");
  });

  it("wraps the highlight from the first suggestion back to the last", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);
    await user.type(tagsField(), "tr");

    // act
    await user.keyboard("{ArrowUp}");

    // assert
    expect(tagsField()).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Create “tr”" }).id,
    );
  });

  it("stops a tag at its maximum length", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField />);

    // act
    await user.type(tagsField(), `${"a".repeat(TAG_LENGTH_LIMIT)}bcd{Enter}`);

    // assert
    expect(chosenTags()).toEqual(["a".repeat(TAG_LENGTH_LIMIT)]);
  });
});

describe("TagInput removing tags", () => {
  it("removes the last tag with Backspace on an empty field", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField initial={["Cycle", "Nutrition"]} />);
    await user.click(tagsField());

    // act
    await user.keyboard("{Backspace}");

    // assert
    expect(chosenTags()).toEqual(["Cycle"]);
  });

  it("removes a tag from its own labelled button", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField initial={["Cycle", "Nutrition"]} />);

    // act
    await user.click(screen.getByRole("button", { name: "Remove Cycle" }));

    // assert
    expect(chosenTags()).toEqual(["Nutrition"]);
  });

  it("returns to the field after a tag's button removes it, with the suggestions closed until she asks for them", async () => {
    // arrange
    const user = userEvent.setup();
    render(<TagField initial={["Cycle", "Nutrition"]} />);

    // act
    await user.click(screen.getByRole("button", { name: "Remove Cycle" }));

    // assert
    expect(tagsField()).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // act
    await user.click(tagsField());

    // assert
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });
});

describe("TagInput field", () => {
  it("takes its own names for the field, the chosen tags and the suggestions", async () => {
    // arrange
    const user = userEvent.setup();
    render(
      <>
        <h2 id="allergens-heading">Food allergens</h2>
        <TagInput
          aria-labelledby="allergens-heading"
          chosenLabel="Chosen allergens"
          maxLength={TAG_LENGTH_LIMIT}
          onChange={() => {}}
          suggestionsLabel="Allergen suggestions"
          value={["Milk"]}
          vocabulary={ALLERGENS}
        />
      </>,
    );

    // act
    await user.click(screen.getByRole("combobox", { name: "Food allergens" }));

    // assert
    expect(
      screen.getByRole("list", { name: "Chosen allergens" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listbox", { name: "Allergen suggestions" }),
    ).toBeInTheDocument();
  });

  it("shows its placeholder in the soft placeholder colour", () => {
    // arrange
    // act
    render(<TagField />);

    // assert
    expect(tagsField()).toHaveClass("placeholder:text-placeholder-soft");
  });
});
