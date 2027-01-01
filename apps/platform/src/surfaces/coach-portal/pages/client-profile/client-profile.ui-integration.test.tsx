// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { Toaster } from "~/shared/design-system/toast";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { clientAction as saveCoachProfile } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/coach/coach-client-profile";
import { clientAction as writeCoachAvatar } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/coach/coach-client-avatar";
import type { ClientProfileView } from "~/bounded-contexts/clients/client-profile/public/client-profile";
import { clientAction as saveIdentity } from "~/bounded-contexts/clients/clients/adapters/inbound/http/coach/coach-client-identity";
import {
  COACH_CLIENT_PROFILE_ROUTE_SEGMENT,
  coachClientFoodAllergensPath,
  coachClientPath,
  coachClientProfilePath,
} from "~/bounded-contexts/clients/clients/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import CoachClientProfileRoute, { ErrorBoundary } from "./client-profile";

const COACH_TIME_ZONE = "Europe/Bucharest";
const CLIENT_ID = "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11";
const IDENTITY_URL = `http://localhost/api/clients/${CLIENT_ID}/identity`;
const COACHING_URL = `http://localhost/api/client-profile/coach/${CLIENT_ID}`;
const AVATAR_URL = `${COACHING_URL}/avatar`;
const SAVED = "Changes saved";
const UNSAVED = "Your changes weren't saved. Try again.";
const NOT_ASKED =
  "Not asked yet. If she answered in text, it's in Dietary restrictions.";
const UNFINISHED = "Pick an allergen from the list, or clear this text";
const NO_ALLERGIES = { known: [], inOwnWords: [] };

const BEFORE_APPROVAL: ClientProfileView = {
  identity: {
    firstName: "Ana",
    lastName: "Popescu",
    email: "ana@example.com",
    dateOfBirth: "1994-03-14",
    gender: "female",
    country: "RO",
    phone: "+40712345678",
  },
  coaching: null,
  coachNotes: null,
  preferences: { preferredCheckInWeekday: null, preferredChannel: null },
  avatarUrl: null,
  startingWeightKg: null,
  currentWeightKg: null,
};

const APPROVED: ClientProfileView = {
  ...BEFORE_APPROVAL,
  coaching: {
    heightCm: 165,
    trainingDays: 3,
    sessionMinutes: 60,
    equipment: ["Full gym"],
    trainingPlace: "Gym",
    limitations: "Left shoulder",
    level: "beginner",
    primaryGoal: "Lose fat",
    goalWeightKg: 62,
    activityLevel: "Lightly active",
    cycleMode: "adapted",
    dietaryRestrictions: "None",
    allergens: null,
  },
  coachNotes: "Prefers mornings.",
  preferences: { preferredCheckInWeekday: "monday", preferredChannel: "email" },
};

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  coachIsIn(COACH_TIME_ZONE);
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

describe("the coach's client profile page", () => {
  it("heads the page with Profile alone, under a way back to her page that shows her name", async () => {
    // arrange, act
    await renderProfilePage({ profile: APPROVED });

    // assert
    const heading = screen.getByRole("heading", { level: 1, name: "Profile" });
    expect(heading.closest("header")).toHaveTextContent(/^Profile$/);
    const back = screen.getByRole("link", { name: "Back to Ana Popescu" });
    expect(back).toHaveAttribute("href", coachClientPath(CLIENT_ID));
    expect(within(back).getByText("Back to")).toHaveClass("sr-only");
    const picture = screen.getByRole("region", { name: "Ana Popescu" });
    expect(within(picture).getByText("ana@example.com")).toBeInTheDocument();
    expect(
      within(picture).getByLabelText("Upload picture"),
    ).toBeInTheDocument();
  });

  it("says her coaching facts fill in once her answers are approved and leaves her preferences out", async () => {
    // arrange, act
    await renderProfilePage({ profile: BEFORE_APPROVAL });

    // assert
    const coaching = screen.getByRole("region", { name: "Coaching" });
    expect(
      within(coaching).getByText(
        "These fill in once her answers are approved.",
      ),
    ).toBeInTheDocument();
    expect(within(coaching).queryByRole("button")).not.toBeInTheDocument();
    expect(
      within(coaching).queryByRole("combobox", { name: "Food allergens" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Preferences" }),
    ).not.toBeInTheDocument();
  });

  it("fills her coaching facts in the coach's units and reads her preferences", async () => {
    // arrange, act
    await renderProfilePage({ profile: APPROVED });

    // assert
    const coaching = screen.getByRole("region", { name: "Coaching" });
    expect(
      within(coaching).getByRole("spinbutton", { name: /^Height/ }),
    ).toHaveValue(165);
    expect(
      within(coaching).getByRole("spinbutton", { name: /^Goal weight/ }),
    ).toHaveValue(62);
    expect(
      within(coaching).getByRole("radio", { name: "3 days" }),
    ).toBeChecked();
    expect(
      within(coaching).getByRole("checkbox", { name: "Full gym" }),
    ).toBeChecked();
    expect(
      within(coaching).getByRole("textbox", { name: /^Coach notes/ }),
    ).toHaveValue("Prefers mornings.");
    const preferences = screen.getByRole("region", { name: "Preferences" });
    expect(within(preferences).getByText("Monday")).toBeInTheDocument();
    expect(within(preferences).getByText("Email")).toBeInTheDocument();
  });

  it("leaves the cycle mode out for a man", async () => {
    // arrange, act
    await renderProfilePage({
      profile: {
        ...APPROVED,
        identity: { ...APPROVED.identity, gender: "male" },
      },
    });

    // assert
    expect(
      screen.queryByRole("group", { name: /^Cycle mode/ }),
    ).not.toBeInTheDocument();
  });

  it("keeps the coach's unsaved coaching changes when a change of gender is saved", async () => {
    // arrange
    const loaded = { profile: APPROVED };
    recordJsonRequests("put", IDENTITY_URL, () => {
      loaded.profile = {
        ...APPROVED,
        identity: { ...APPROVED.identity, gender: "male" },
      };

      return HttpResponse.json({ status: "saved" });
    });
    const user = await renderProfilePage(loaded);
    const about = screen.getByRole("region", { name: "About her" });
    const coaching = screen.getByRole("region", { name: "Coaching" });
    await user.type(
      within(coaching).getByRole("textbox", { name: /^Limitations/ }),
      " and right knee",
    );

    // act
    await user.click(within(about).getByRole("radio", { name: "Male" }));
    await user.click(
      within(about).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: /^Cycle mode/ }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(screen.getByRole("region", { name: "Coaching" })).getByRole(
        "textbox",
        { name: /^Limitations/ },
      ),
    ).toHaveValue("Left shoulder and right knee");
  });

  it("keeps her email read-only and says why when the coach asks", async () => {
    // arrange
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.hover(
      screen.getByRole("button", { name: "Why the email can't be changed" }),
    );

    // assert
    expect(
      await screen.findByText(
        "She signs in and pays with this address, so it can't be changed.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /email/i }),
    ).not.toBeInTheDocument();
  });

  it("saves what the coach changes about her and confirms it", async () => {
    // arrange
    const saves = recordJsonRequests("put", IDENTITY_URL, () =>
      HttpResponse.json({ status: "saved" }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const about = screen.getByRole("region", { name: "About her" });
    const save = within(about).getByRole("button", { name: "Save changes" });
    expect(save).toBeDisabled();

    // act
    await user.clear(
      within(about).getByRole("textbox", { name: /^First name/ }),
    );
    await user.type(
      within(about).getByRole("textbox", { name: /^First name/ }),
      "Anna",
    );
    await user.click(save);

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves).toEqual([
      {
        country: "RO",
        dateOfBirth: "1994-03-14",
        firstName: "Anna",
        gender: "female",
        lastName: "Popescu",
        phoneCountry: "RO",
        phoneNumber: "712345678",
      },
    ]);
    expect(save).toBeDisabled();
  });

  it("explains a missing first name at the field without sending anything", async () => {
    // arrange
    const saves = recordJsonRequests("put", IDENTITY_URL, () =>
      HttpResponse.json({ status: "saved" }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const about = screen.getByRole("region", { name: "About her" });

    // act
    await user.clear(
      within(about).getByRole("textbox", { name: /^First name/ }),
    );
    await user.click(
      within(about).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(
      within(about).getByRole("textbox", { name: /^First name/ }),
    ).toHaveAccessibleDescription("Enter an answer.");
    expect(saves).toEqual([]);
  });

  it("explains a phone number the server refuses at the field and keeps what she entered", async () => {
    // arrange
    recordJsonRequests("put", IDENTITY_URL, () =>
      HttpResponse.json({ problems: { phone: "invalid" } }, { status: 422 }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const about = screen.getByRole("region", { name: "About her" });
    await user.type(
      within(about).getByRole("textbox", { name: /^Last name/ }),
      "-Ionescu",
    );

    // act
    await user.click(
      within(about).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(
      await within(about).findByText(
        "Enter a phone number with digits only, 4 to 14 digits after the country code.",
      ),
    ).toBeInTheDocument();
    expect(
      within(about).getByRole("textbox", { name: /^Last name/ }),
    ).toHaveValue("Popescu-Ionescu");
  });

  it("saves her coaching facts in metric with the coach notes", async () => {
    // arrange
    const saves = recordJsonRequests("put", COACHING_URL, () =>
      HttpResponse.json({ status: "saved" }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const coaching = screen.getByRole("region", { name: "Coaching" });

    // act
    await user.click(
      within(coaching).getByRole("checkbox", { name: "Bodyweight only" }),
    );
    await user.click(
      within(coaching).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves).toEqual([
      {
        coaching: {
          activityLevel: "Lightly active",
          cycleMode: "adapted",
          dietaryRestrictions: "None",
          equipment: ["Bodyweight only"],
          goalWeightKg: 62,
          heightCm: 165,
          level: "beginner",
          limitations: "Left shoulder",
          primaryGoal: "Lose fat",
          sessionMinutes: 60,
          trainingDays: 3,
          trainingPlace: "Gym",
          allergens: null,
        },
        coachNotes: "Prefers mornings.",
      },
    ]);
  });

  it("explains a height out of range at the field without sending anything", async () => {
    // arrange
    const saves = recordJsonRequests("put", COACHING_URL, () =>
      HttpResponse.json({ status: "saved" }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const coaching = screen.getByRole("region", { name: "Coaching" });
    const height = within(coaching).getByRole("spinbutton", {
      name: /^Height/,
    });

    // act
    await user.clear(height);
    await user.type(height, "300");
    await user.click(
      within(coaching).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(height).toHaveAccessibleDescription(
      "Enter a height between 120 and 230 cm.",
    );
    expect(saves).toEqual([]);
  });

  it("explains coach notes past 500 characters at the field without sending anything", async () => {
    // arrange
    const saves = recordJsonRequests("put", COACHING_URL, () =>
      HttpResponse.json({ status: "saved" }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const coaching = screen.getByRole("region", { name: "Coaching" });
    const notes = within(coaching).getByRole("textbox", {
      name: /^Coach notes/,
    });
    await user.clear(notes);
    await user.click(notes);
    await user.paste("a".repeat(501));

    // act
    await user.click(
      within(coaching).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(notes).toHaveAccessibleDescription(
      "Only you see these. Keep it to 500 characters or fewer.",
    );
    expect(saves).toEqual([]);
  });

  it("explains what each cycle mode means when the coach asks", async () => {
    // arrange
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.hover(
      screen.getByRole("button", { name: "What cycle mode means" }),
    );

    // assert
    expect(
      await screen.findByText(
        "— no cycle-driven adjustments; the low-energy session stays available.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps the coach's notes and says they weren't saved when the save is refused", async () => {
    // arrange
    recordJsonRequests("put", COACHING_URL, () =>
      HttpResponse.json({ error: "changed-meanwhile" }, { status: 409 }),
    );
    const user = await renderProfilePage({ profile: APPROVED });
    const coaching = screen.getByRole("region", { name: "Coaching" });
    const notes = within(coaching).getByRole("textbox", {
      name: /^Coach notes/,
    });

    // act
    await user.type(notes, " Works nights.");
    await user.click(
      within(coaching).getByRole("button", { name: "Save changes" }),
    );

    // assert
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
    expect(notes).toHaveValue("Prefers mornings. Works nights.");
  });
});

describe("her food allergens on the coach's profile page", () => {
  it("shows her allergens and saves what the coach changes", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({
      profile: withAllergens({ known: ["peanuts"], inOwnWords: ["kiwi"] }),
    });
    const shown = chosenAllergens();

    // act
    await user.type(allergensField(), "Sesame{Enter}");
    await user.click(
      within(coachingCard()).getByRole("button", { name: "Remove kiwi" }),
    );
    await user.click(saveCoaching());

    // assert
    expect(shown).toEqual(["Peanuts", "kiwi"]);
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([["Peanuts", "Sesame"]]);
    expect(noAllergies()).not.toBeChecked();
  });

  it("sits between her dietary restrictions and the coach's notes", async () => {
    // arrange, act
    await renderProfilePage({ profile: APPROVED });

    // assert
    const dietary = within(coachingCard()).getByRole("textbox", {
      name: /^Dietary restrictions/,
    });
    const notes = within(coachingCard()).getByRole("textbox", {
      name: /^Coach notes/,
    });
    expect(comesBefore(dietary, allergensField())).toBe(true);
    expect(comesBefore(allergensField(), notes)).toBe(true);
  });

  it("records no allergies", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.click(noAllergies());
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([[]]);
    expect(noAllergies()).toBeChecked();
    expect(allergensField()).not.toHaveAccessibleDescription();
  });

  it("saves a man's allergens and keeps his stored cycle mode", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({
      profile: {
        ...APPROVED,
        identity: { ...APPROVED.identity, gender: "male" },
      },
    });

    // act
    await user.click(noAllergies());
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves).toEqual([
      expect.objectContaining({
        coaching: expect.objectContaining({
          allergens: [],
          cycleMode: "adapted",
        }),
      }),
    ]);
  });

  it("shows listed allergens before own words once saved", async () => {
    // arrange
    recordCoachingSaves();
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.type(allergensField(), "kiwi{Enter}Milk{Enter}");
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(chosenAllergens()).toEqual(["Milk", "kiwi"]);
  });

  it("reads not asked yet, and says where an earlier answer is", async () => {
    // arrange, act
    await renderProfilePage({ profile: APPROVED });

    // assert
    expect(chosenAllergens()).toEqual([]);
    expect(noAllergies()).not.toBeChecked();
    expect(allergensField()).toHaveAccessibleDescription(NOT_ASKED);
  });

  it.each([
    ["male", "If he answered in text"],
    ["prefer_not_to_say", "If they answered in text"],
  ] as const)(
    "names a client whose gender is %s by pronoun in the hint",
    async (gender, opening) => {
      // arrange, act
      await renderProfilePage({
        profile: { ...APPROVED, identity: { ...APPROVED.identity, gender } },
      });

      // assert
      expect(allergensField()).toHaveAccessibleDescription(
        `Not asked yet. ${opening}, it's in Dietary restrictions.`,
      );
    },
  );

  it("shows no hint once her allergens or no allergies are recorded", async () => {
    // arrange, act
    await renderProfilePage({ profile: withAllergens(NO_ALLERGIES) });

    // assert
    expect(noAllergies()).toBeChecked();
    expect(allergensField()).not.toHaveAccessibleDescription();
  });

  it("goes back to not asked when the last allergen is removed", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({
      profile: withAllergens({ known: ["milk"], inOwnWords: [] }),
    });

    // act
    await user.click(
      within(coachingCard()).getByRole("button", { name: "Remove Milk" }),
    );
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([null]);
    expect(noAllergies()).not.toBeChecked();
    expect(allergensField()).toHaveAccessibleDescription(NOT_ASKED);
  });

  it("goes back to not asked when no allergies is unticked", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({
      profile: withAllergens(NO_ALLERGIES),
    });

    // act
    await user.click(noAllergies());
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([null]);
    expect(allergensField()).toHaveAccessibleDescription(NOT_ASKED);
  });

  it("clears chips and unfinished text when no allergies is ticked", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({
      profile: withAllergens({ known: ["peanuts"], inOwnWords: ["kiwi"] }),
    });
    await user.type(allergensField(), "ses");
    await user.click(saveCoaching());
    await waitFor(() =>
      expect(allergensField()).toHaveAccessibleDescription(UNFINISHED),
    );

    // act
    await user.click(noAllergies());

    // assert
    expect(noAllergies()).toBeChecked();
    expect(noAllergies()).toHaveFocus();
    expect(chosenAllergens()).toEqual([]);
    expect(allergensField()).toHaveValue("");
    expect(allergensField()).toBeValid();
    expect(allergensField()).not.toHaveAccessibleDescription();
    await user.click(saveCoaching());
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([[]]);
  });

  it("unticks no allergies when an allergen is added, not while the coach types", async () => {
    // arrange
    const user = await renderProfilePage({
      profile: withAllergens(NO_ALLERGIES),
    });

    // act
    await user.type(allergensField(), "mil");
    const tickedWhileTyping = noAllergies().getAttribute("aria-checked");
    await user.keyboard("{Enter}");

    // assert
    expect(tickedWhileTyping).toBe("true");
    expect(chosenAllergens()).toEqual(["Milk"]);
    expect(noAllergies()).not.toBeChecked();
  });

  it("blocks the save while text in the field is unfinished", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.type(allergensField(), "pea");
    await user.click(saveCoaching());

    // assert
    await waitFor(() => expect(allergensField()).toHaveFocus());
    expect(allergensField()).toBeInvalid();
    expect(allergensField()).toHaveAccessibleDescription(
      `${NOT_ASKED} ${UNFINISHED}`,
    );
    expect(allergensField()).toHaveValue("pea");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(saves).toEqual([]);
  });

  it("saves once the unfinished text is cleared", async () => {
    // arrange
    const saves = recordCoachingSaves();
    const user = await renderProfilePage({ profile: APPROVED });
    await user.type(allergensField(), "Milk{Enter}pea");
    await user.click(saveCoaching());
    await waitFor(() => expect(allergensField()).toBeInvalid());

    // act
    await user.clear(allergensField());
    const validOnceCleared = allergensField().getAttribute("aria-invalid");
    await user.click(saveCoaching());

    // assert
    expect(validOnceCleared).toBe("false");
    expect(await screen.findByText(SAVED)).toBeInTheDocument();
    expect(saves.map(allergensIn)).toEqual([["Milk"]]);
  });

  it("keeps the coach's allergens when the save fails", async () => {
    // arrange
    recordJsonRequests("put", COACHING_URL, () =>
      HttpResponse.json({ error: "changed-meanwhile" }, { status: 409 }),
    );
    const user = await renderProfilePage({
      profile: withAllergens({ known: ["peanuts"], inOwnWords: [] }),
    });

    // act
    await user.type(allergensField(), "Kiwi{Enter}");
    await user.click(saveCoaching());

    // assert
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
    expect(chosenAllergens()).toEqual(["Peanuts", "Kiwi"]);
    expect(noAllergies()).not.toBeChecked();
    expect(saveCoaching()).toBeEnabled();
  });

  it("announces the change", async () => {
    // arrange
    const user = await renderProfilePage({ profile: APPROVED });
    const status = within(coachingCard()).getByRole("status");
    const announced = [status.textContent];

    // act
    await user.click(noAllergies());
    announced.push(status.textContent);
    await user.type(allergensField(), "Milk{Enter}kiwi{Enter}");
    announced.push(status.textContent);
    await user.click(
      within(coachingCard()).getByRole("button", { name: "Remove Milk" }),
    );
    await user.click(
      within(coachingCard()).getByRole("button", { name: "Remove kiwi" }),
    );
    announced.push(status.textContent);

    // assert
    expect(announced).toEqual([
      "",
      "Food allergens: No allergies",
      "Food allergens: Milk, kiwi",
      "Food allergens: Not asked yet",
    ]);
  });
});

describe("the coach's profile page opened at her food allergens", () => {
  const AT_FOOD_ALLERGENS = {
    address: coachClientFoodAllergensPath(CLIENT_ID),
  };

  function allergensGroup(): HTMLElement {
    return within(coachingCard()).getByRole("group", {
      name: "Food allergens",
    });
  }

  it("puts the focus on the group, which says she was not asked yet, with the suggestions closed", async () => {
    // arrange
    const scrolledTo: { element: Element; how: unknown }[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
      how,
    ) {
      scrolledTo.push({ element: this, how });
    });

    // act
    await renderProfilePage({ profile: APPROVED }, AT_FOOD_ALLERGENS);

    // assert
    await waitFor(() => expect(allergensGroup()).toHaveFocus());
    expect(allergensGroup()).toHaveAccessibleDescription(NOT_ASKED);
    expect(allergensGroup()).toHaveAttribute("id", "food-allergens");
    expect(allergensField()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(scrolledTo).toEqual([
      {
        element: allergensGroup(),
        how: { behavior: "instant", block: "center" },
      },
    ]);
  });

  it("moves to the field on Tab, and tints the group only while it has the focus itself", async () => {
    // arrange
    const user = await renderProfilePage(
      { profile: APPROVED },
      AT_FOOD_ALLERGENS,
    );
    await waitFor(() => expect(allergensGroup()).toHaveFocus());
    expect(allergensGroup()).toHaveClass("focus:bg-surface-brand-soft");

    // act
    await user.tab();

    // assert
    expect(allergensField()).toHaveFocus();
    expect(allergensGroup()).not.toHaveClass("bg-surface-brand-soft");
  });

  it("has no description once her allergens are recorded", async () => {
    // arrange, act
    await renderProfilePage(
      { profile: withAllergens({ known: [], inOwnWords: ["kiwi"] }) },
      AT_FOOD_ALLERGENS,
    );

    // assert
    await waitFor(() => expect(allergensGroup()).toHaveFocus());
    expect(allergensGroup()).not.toHaveAccessibleDescription();
  });

  it("puts the focus on the Coaching heading while her answers are unavailable", async () => {
    // arrange, act
    await renderProfilePage({ profile: BEFORE_APPROVAL }, AT_FOOD_ALLERGENS);

    // assert
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Coaching" })).toHaveFocus(),
    );
  });

  it("leaves the focus alone when the address names no field", async () => {
    // arrange, act
    await renderProfilePage({ profile: APPROVED });

    // assert
    expect(allergensGroup()).not.toHaveFocus();
  });
});

describe("her picture on the coach's profile page", () => {
  it("uploads a picture the coach chooses and confirms it", async () => {
    // arrange
    const uploads = recordUploads("post");
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.upload(
      screen.getByLabelText("Upload picture"),
      new File(["png"], "ana.png", { type: "image/png" }),
    );

    // assert
    expect(
      await screen.findByText("Profile picture updated"),
    ).toBeInTheDocument();
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatch(/name="avatar"; filename=/);
  });

  it("refuses a file that is not a picture without sending it", async () => {
    // arrange
    const uploads = recordUploads("post");
    const user = await renderProfilePage(
      { profile: APPROVED },
      { applyAccept: false },
    );

    // act
    await user.upload(
      screen.getByLabelText("Upload picture"),
      new File(["%PDF"], "plan.pdf", { type: "application/pdf" }),
    );

    // assert
    expect(
      await screen.findByText("Choose a JPEG, PNG or WebP under 10 MB."),
    ).toBeInTheDocument();
    expect(uploads).toEqual([]);
  });

  it("says the picture wasn't saved when the upload fails", async () => {
    // arrange
    server.use(
      http.post(AVATAR_URL, () =>
        HttpResponse.json({ error: "ended" }, { status: 409 }),
      ),
    );
    const user = await renderProfilePage({ profile: APPROVED });

    // act
    await user.upload(
      screen.getByLabelText("Upload picture"),
      new File(["png"], "ana.png", { type: "image/png" }),
    );

    // assert
    expect(
      await screen.findByText("The picture wasn't saved. Try again."),
    ).toBeInTheDocument();
  });

  it("removes her picture once the coach confirms", async () => {
    // arrange
    const removals = recordUploads("delete");
    const user = await renderProfilePage({
      profile: {
        ...APPROVED,
        avatarUrl: `/api/client-profile/avatar/${CLIENT_ID}`,
      },
    });
    const picture = screen.getByRole("region", { name: "Ana Popescu" });
    expect(within(picture).getByRole("img")).toHaveAccessibleName(
      "Ana Popescu's profile picture",
    );
    await user.click(within(picture).getByRole("button", { name: "Remove" }));

    // act
    await user.click(
      within(
        screen.getByRole("dialog", { name: "Remove the profile picture?" }),
      ).getByRole("button", { name: "Remove" }),
    );

    // assert
    expect(
      await screen.findByText("Profile picture removed"),
    ).toBeInTheDocument();
    expect(removals).toHaveLength(1);
  });
});

function coachIsIn(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

function recordJsonRequests(
  method: "put",
  url: string,
  answer: () => Response,
): unknown[] {
  const requests: unknown[] = [];

  server.use(
    http[method](url, async ({ request }) => {
      requests.push(await request.json());

      return answer();
    }),
  );

  return requests;
}

function recordCoachingSaves(): unknown[] {
  return recordJsonRequests("put", COACHING_URL, () =>
    HttpResponse.json({ status: "saved" }),
  );
}

function allergensIn(request: unknown): unknown {
  return (request as { coaching: { allergens: unknown } }).coaching.allergens;
}

function withAllergens(
  allergens: NonNullable<ClientProfileView["coaching"]>["allergens"],
): ClientProfileView {
  return {
    ...APPROVED,
    coaching: APPROVED.coaching && { ...APPROVED.coaching, allergens },
  };
}

function coachingCard(): HTMLElement {
  return screen.getByRole("region", { name: "Coaching" });
}

function allergensField(): HTMLElement {
  return within(coachingCard()).getByRole("combobox", {
    name: "Food allergens",
  });
}

function noAllergies(): HTMLElement {
  return within(coachingCard()).getByRole("checkbox", {
    name: "No allergies",
  });
}

function saveCoaching(): HTMLElement {
  return within(coachingCard()).getByRole("button", { name: "Save changes" });
}

function chosenAllergens(): (string | null)[] {
  const list = within(coachingCard()).queryByRole("list", {
    name: "Chosen allergens",
  });

  return list
    ? within(list)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    : [];
}

function comesBefore(one: HTMLElement, other: HTMLElement): boolean {
  return (
    (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !==
    0
  );
}

function recordUploads(method: "post" | "delete"): string[] {
  const requests: string[] = [];

  server.use(
    http[method](AVATAR_URL, async ({ request }) => {
      requests.push(await request.text());

      return HttpResponse.json({
        status: method === "post" ? "uploaded" : "removed",
      });
    }),
  );

  return requests;
}

async function renderProfilePage(
  loaded: { profile: ClientProfileView },
  {
    address = coachClientProfilePath(CLIENT_ID),
    ...options
  }: Parameters<typeof userEvent.setup>[0] & { address?: string } = {},
) {
  const user = userEvent.setup(options);
  const router = createMemoryRouter(
    [
      {
        Component: () => (
          <>
            <Outlet />
            <Toaster />
          </>
        ),
        children: [
          {
            Component: CoachClientProfileRoute,
            ErrorBoundary,
            loader: () => ({ clientId: CLIENT_ID, profile: loaded.profile }),
            path: `/coach/${COACH_CLIENT_PROFILE_ROUTE_SEGMENT}`,
          },
          {
            action: frameworkModeAction(saveIdentity),
            path: "/api/clients/:clientId/identity",
          },
          {
            action: frameworkModeAction(saveCoachProfile),
            path: "/api/client-profile/coach/:clientId",
          },
          {
            action: frameworkModeAction(writeCoachAvatar),
            path: "/api/client-profile/coach/:clientId/avatar",
          },
        ],
      },
    ],
    { initialEntries: [address] },
  );

  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { level: 1, name: "Profile" });

  return user;
}
