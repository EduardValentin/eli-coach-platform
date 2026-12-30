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
import { createMemoryRouter, redirect, RouterProvider } from "react-router";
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

import { clientAction as saveUnitPreference } from "~/bounded-contexts/clients/client-profile/adapters/inbound/http/client/unit-preference";
import type { ClientSettingsView } from "~/bounded-contexts/clients/client-profile/public/client-settings";
import type { OwnClientProfileView } from "~/bounded-contexts/clients/client-profile/public/own-client-profile";
import { CLIENT_PROFILE_API_PATHS } from "~/bounded-contexts/clients/client-profile/public/paths";
import { CLIENT_ENDED_PATH } from "~/bounded-contexts/clients/clients/public/paths";
import { clientAction as cancelSubscription } from "~/bounded-contexts/sales/subscriptions/adapters/inbound/http/client/subscription-cancellation";
import type { ClientSettings } from "~/bounded-contexts/sales/subscriptions/public/client-subscription";
import {
  CLIENT_SETTINGS_PATH,
  SUBSCRIPTIONS_API_PATHS,
} from "~/bounded-contexts/sales/subscriptions/public/paths";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import SettingsRoute from "./settings";

const CANCELLATION_URL = SUBSCRIPTIONS_API_PATHS.subscriptionCancellation;
const UNIT_PREFERENCE_URL = `http://localhost${CLIENT_PROFILE_API_PATHS.unitPreference}`;
const UNSAVED = "Your changes weren't saved. Try again.";

const METRIC = { weightUnit: "kg", heightUnit: "cm" } as const;
const IMPERIAL = { weightUnit: "lb", heightUnit: "ft-in" } as const;

const SUBMITTED_SETTINGS: ClientSettingsView = {
  units: METRIC,
  preferredCheckInWeekday: null,
  preferredChannel: null,
};

const APPROVED_SETTINGS: ClientSettingsView = {
  units: METRIC,
  preferredCheckInWeekday: "monday",
  preferredChannel: "email",
};

const SUBMITTED_PROFILE: OwnClientProfileView = {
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
  preferences: { preferredCheckInWeekday: null, preferredChannel: null },
  avatarUrl: null,
  startingWeightKg: 67.4,
  currentWeightKg: 66.1,
};

const APPROVED_PROFILE: OwnClientProfileView = {
  ...SUBMITTED_PROFILE,
  coaching: {
    heightCm: 170,
    trainingDays: 3,
    sessionMinutes: 60,
    equipment: ["Full gym"],
    trainingPlace: "Gym",
    limitations: "",
    level: "beginner",
    primaryGoal: "Lose fat",
    goalWeightKg: 62,
    activityLevel: "Lightly active",
    cycleMode: "adapted",
    dietaryRestrictions: "None",
    allergens: null,
  },
  preferences: APPROVED_SETTINGS,
};

const WAITING_REFUNDABLE: ClientSettings = {
  subscription: {
    bundleId: "3-months",
    months: 3,
    amountCents: 44_700,
    currency: "eur",
    paidAt: "2026-09-28T09:00:00.000Z",
    status: "not-started",
    cancelledAt: null,
    accessEndsAt: null,
    renewsOn: null,
    paymentProblem: false,
  },
  cancellation: {
    rule: "full-refund",
    withdrawalDeadline: "2026-10-12T09:00:00.000Z",
    paidThrough: "2026-12-28T09:00:00.000Z",
    refundCents: 44_700,
  },
  startNowUntil: "2026-10-12T09:00:00.000Z",
  card: { brand: "visa", lastFour: "4242", expiryMonth: 12, expiryYear: 2034 },
};

const NO_REFUND: ClientSettings = {
  ...WAITING_REFUNDABLE,
  cancellation: {
    rule: "no-refund",
    withdrawalDeadline: "2026-10-12T09:00:00.000Z",
    paidThrough: "2026-12-28T09:00:00.000Z",
  },
  startNowUntil: null,
};

const CANCELLED: ClientSettings = {
  subscription: {
    ...WAITING_REFUNDABLE.subscription,
    status: "cancelled",
    cancelledAt: "2026-10-14T09:00:00.000Z",
    accessEndsAt: "2026-12-28T09:00:00.000Z",
  },
  cancellation: null,
  startNowUntil: null,
  card: WAITING_REFUNDABLE.card,
};

const WAITING_PAST_PAID_THROUGH: ClientSettings = {
  ...NO_REFUND,
  cancellation: {
    rule: "no-refund-ends-now",
    withdrawalDeadline: "2026-10-12T09:00:00.000Z",
    paidThrough: "2026-12-28T09:00:00.000Z",
  },
};

const ACTIVE_PAST_PAID_THROUGH: ClientSettings = {
  ...WAITING_PAST_PAID_THROUGH,
  subscription: {
    ...WAITING_PAST_PAID_THROUGH.subscription,
    status: "active",
    renewsOn: "2026-12-28T09:00:00.000Z",
  },
};

const ACTIVE_PAID_THROUGH = "2027-02-02T10:15:30.250Z";

const ACTIVE_NO_REFUND: ClientSettings = {
  ...NO_REFUND,
  subscription: {
    ...NO_REFUND.subscription,
    status: "active",
    renewsOn: ACTIVE_PAID_THROUGH,
  },
  cancellation: {
    rule: "no-refund",
    withdrawalDeadline: "2026-10-12T09:00:00.000Z",
    paidThrough: ACTIVE_PAID_THROUGH,
  },
};

const FULL_REFUND_FACTS =
  "Until 12 October you can cancel for a full refund. Your access ends right away.";
const NO_REFUND_FACTS =
  "You won't be charged again, there is no refund for the coaching already paid, and your access stays until 28 December.";
const ENDS_RIGHT_AWAY_LINE =
  "You won't be charged again, there is no refund for the coaching already paid, and your access ends right away.";
const PAYMENT_PROBLEM_LINE =
  "Your last payment didn't go through. Update your card to keep your coaching going.";
const CARD_DESCRIPTION = "Visa ending in 4242 Expires 12/34";
const CANCEL_UNAVAILABLE =
  "Your coaching couldn't be cancelled just now. Nothing has changed, so please try again.";

type OfferedCancellation = NonNullable<ClientSettings["cancellation"]>["rule"];

type Loaded = { settings: ClientSettings; ended: boolean };

const server = setupServer();

let storedClientSettings: ClientSettingsView | null = null;

beforeAll(() => {
  server.listen({ onUnhandledRequest: "error" });
});

beforeEach(() => {
  readerIsIn("Europe/Bucharest");
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

describe("the settings page", () => {
  it("heads the page with what it holds and frames her subscription as its own section", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    expect(
      screen.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(
      screen.getByText(
        "Your coaching, and how your measurements are shown across the app.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Subscription" }),
    ).toBeInTheDocument();
  });

  it("names her plan with the day she paid while her program has not started", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    const section = screen.getByRole("region", { name: "Subscription" });
    expect(within(section).getByText("3 months of coaching")).toBeVisible();
    expect(
      within(section).getByText(
        "Paid 28 September · starts when your program is delivered.",
      ),
    ).toBeVisible();
  });

  it("offers the full refund until her withdrawal deadline and names the row for assistive technology", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    expect(screen.getByText(FULL_REFUND_FACTS)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Cancel" }),
    ).toHaveAccessibleDescription(`Cancellation ${FULL_REFUND_FACTS}`);
  });

  it("says she keeps her access without a refund once the withdrawal right is gone", async () => {
    // arrange, act
    await renderSettings({ settings: NO_REFUND });

    // assert
    expect(screen.getByText(NO_REFUND_FACTS)).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Cancel" }),
    ).toHaveAccessibleDescription(`Cancellation ${NO_REFUND_FACTS}`);
  });

  it("reads when she cancelled and until when her access stays, with nothing left to cancel or change", async () => {
    // arrange, act
    await renderSettings({ settings: CANCELLED });

    // assert
    expect(
      screen.getByText(
        "Paid 28 September · cancelled 14 October · access until 28 December.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Cancel" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Change" }),
    ).not.toBeInTheDocument();
  });

  it("drops the subscription section once her coaching has ended", async () => {
    // arrange, act
    await renderSettings({
      settings: {
        ...CANCELLED,
        subscription: { ...CANCELLED.subscription, status: "ended" },
      },
      waitFor: () => screen.findByRole("heading", { name: "Settings" }),
    });

    // assert
    expect(
      screen.queryByRole("region", { name: "Subscription" }),
    ).not.toBeInTheDocument();
  });
});

describe("her plan from day 1", () => {
  it("reads Active until her renewal date and renews then unless she cancels first", async () => {
    // arrange, act
    await renderSettings({ settings: ACTIVE_NO_REFUND });

    // assert
    expect(
      within(planRow()).getByText(
        "Active until 2 February · renews then unless you cancel first.",
      ),
    ).toBeVisible();
  });

  it("names the same date in the cancellation facts of an Active client", async () => {
    // arrange, act
    await renderSettings({ settings: ACTIVE_NO_REFUND });

    // assert
    expect(
      within(cancellationRow()).getByText(
        "You won't be charged again, there is no refund for the coaching already paid, and your access stays until 2 February.",
      ),
    ).toBeVisible();
  });

  it("still reads Paid <day> · starts when your program is delivered. before day 1", async () => {
    // arrange, act
    await renderSettings({ settings: NO_REFUND });

    // assert
    expect(
      within(planRow()).getByText(
        "Paid 28 September · starts when your program is delivered.",
      ),
    ).toBeVisible();
    expect(screen.queryByText(/^Active until/)).not.toBeInTheDocument();
  });

  it("still reads Active until her paid-through once it has passed, with the ends-right-away cancellation facts", async () => {
    // arrange, act
    await renderSettings({ settings: ACTIVE_PAST_PAID_THROUGH });

    // assert
    expect(
      within(planRow()).getByText(
        "Active until 28 December · renews then unless you cancel first.",
      ),
    ).toBeVisible();
    expect(
      within(cancellationRow()).getByText(ENDS_RIGHT_AWAY_LINE),
    ).toBeVisible();
  });
});

describe("her payment method", () => {
  it("reads the card on file as the row's description and names Change with it", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    const row = paymentMethodRow();
    expect(within(row).getByText("Visa")).toBeVisible();
    expect(within(row).getByText("•••• 4242")).toBeVisible();
    expect(within(row).getByText("Expires 12/34")).toBeVisible();
    expect(
      within(row).getByRole("button", { name: "Change" }),
    ).toHaveAccessibleDescription(`Payment method ${CARD_DESCRIPTION}`);
  });

  it.each([
    ["mastercard", "Mastercard"],
    ["eftpos_au", "Card"],
  ])("names a %s card on file as %s", async (brand, label) => {
    // arrange
    const card = { brand, lastFour: "4444", expiryMonth: 3, expiryYear: 2031 };

    // act
    await renderSettings({ settings: { ...WAITING_REFUNDABLE, card } });

    // assert
    expect(
      within(paymentMethodRow()).getByRole("button", { name: "Change" }),
    ).toHaveAccessibleDescription(
      `Payment method ${label} ending in 4444 Expires 03/31`,
    );
  });

  it("says when no payment method is configured", async () => {
    // arrange, act
    await renderSettings({ settings: { ...WAITING_REFUNDABLE, card: null } });

    // assert
    const row = paymentMethodRow();
    expect(within(row).getByText("No payment method configured")).toBeVisible();
    expect(
      within(row).getByRole("button", { name: "Change" }),
    ).toHaveAccessibleDescription(
      "Payment method No payment method configured",
    );
  });

  it("keeps the payment problem under the card", async () => {
    // arrange, act
    await renderSettings({
      settings: {
        ...WAITING_REFUNDABLE,
        subscription: {
          ...WAITING_REFUNDABLE.subscription,
          paymentProblem: true,
        },
      },
    });

    // assert
    const row = paymentMethodRow();
    const card = within(row).getByText("Expires 12/34");
    const problem = within(row).getByRole("status");
    expect(
      card.compareDocumentPosition(problem) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("hands her to the payment provider through a native form post", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    const change = screen.getByRole("button", { name: "Change" });
    expect(change).toHaveAttribute("type", "submit");
    const form = change.closest("form");
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveAttribute(
      "action",
      "/api/subscriptions/payment-method-session",
    );
  });

  it("announces that her last payment failed beside the way to update her card", async () => {
    // arrange, act
    await renderSettings({
      settings: {
        ...WAITING_REFUNDABLE,
        subscription: {
          ...WAITING_REFUNDABLE.subscription,
          paymentProblem: true,
        },
      },
    });

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(PAYMENT_PROBLEM_LINE);
    expect(
      screen.getByRole("button", { name: "Change" }),
    ).toHaveAccessibleDescription(
      `Payment method ${CARD_DESCRIPTION} ${PAYMENT_PROBLEM_LINE}`,
    );
  });

  it("tells her the payment details could not be opened when the provider sent her back", async () => {
    // arrange, act
    await renderSettings({
      entry: `${CLIENT_SETTINGS_PATH}?paymentMethod=unavailable`,
      settings: WAITING_REFUNDABLE,
    });

    // assert
    const problem =
      "Your payment details couldn't be opened just now. Please try again.";
    expect(screen.getByRole("alert")).toHaveTextContent(problem);
    expect(
      screen.getByRole("button", { name: "Change" }),
    ).toHaveAccessibleDescription(
      `Payment method ${CARD_DESCRIPTION} ${problem}`,
    );
  });
});

describe("cancelling within her withdrawal period", () => {
  it("asks before cancelling, with the full refund as title, body and confirm", async () => {
    // arrange
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    const dialog = screen.getByRole("dialog", {
      description: "You'll get a full refund and your access ends right away.",
      name: "Cancel and get a full refund",
    });
    expect(
      within(dialog).getByRole("button", {
        name: "Cancel and get a full refund",
      }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("button", { name: "Keep my coaching" }),
    ).toBeVisible();
  });

  it("keeps her keyboard inside the dialog", async () => {
    // arrange
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("dialog");

    // act
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();

    // assert
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it.each([
    [
      "Escape",
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.keyboard("{Escape}");
      },
    ],
    [
      "Keep my coaching",
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(
          screen.getByRole("button", { name: "Keep my coaching" }),
        );
      },
    ],
  ])(
    "closes on %s without cancelling and hands focus back to Cancel",
    async (_way, dismiss) => {
      // arrange
      const requests = recordCancellations(cancelledWith("full-refund"));
      const user = await renderSettings({ settings: WAITING_REFUNDABLE });
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      // act
      await dismiss(user);

      // assert
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
      expect(requests).toEqual([]);
    },
  );

  it("cancels and lands on the ended page once the portal closes behind her", async () => {
    // arrange
    const requests = recordCancellations(cancelledWith("full-refund"));
    const loaded: Loaded = { settings: WAITING_REFUNDABLE, ended: false };
    const user = await renderSettings(loaded);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    loaded.ended = true;

    // act
    await user.click(
      screen.getByRole("button", { name: "Cancel and get a full refund" }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Ended page" }),
    ).toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it("holds the confirm button busy while the cancellation is on its way", async () => {
    // arrange
    let release: () => void = () => {};
    server.use(
      http.post(`*${CANCELLATION_URL}`, async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });

        return cancelledWith("no-refund");
      }),
    );
    const user = await renderSettings({ settings: NO_REFUND });
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // act
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel subscription",
      }),
    );

    // assert
    expect(
      await screen.findByRole("button", { name: "Cancelling…" }),
    ).toBeDisabled();
    release();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});

describe("cancelling once her withdrawal right is gone", () => {
  it("asks with the no-refund facts as body and Cancel subscription as title and confirm", async () => {
    // arrange
    const user = await renderSettings({ settings: NO_REFUND });

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    const dialog = screen.getByRole("dialog", {
      description: NO_REFUND_FACTS,
      name: "Cancel subscription",
    });
    expect(
      within(dialog).getByRole("button", { name: "Cancel subscription" }),
    ).toBeVisible();
  });

  it("confirms with a toast, moves her focus to the section and reads her access end", async () => {
    // arrange
    const requests = recordCancellations(cancelledWith("no-refund"));
    const loaded: Loaded = { settings: NO_REFUND, ended: false };
    const user = await renderSettings(loaded);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    loaded.settings = CANCELLED;

    // act
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel subscription",
      }),
    );

    // assert
    expect(
      await screen.findByText(
        "Subscription cancelled. Your access stays until 28 December.",
      ),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 2, name: "Subscription" }),
      ).toHaveFocus();
    });
    expect(
      await screen.findByText(
        "Paid 28 September · cancelled 14 October · access until 28 December.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Cancel" }),
    ).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });
});

describe("a cancellation whose access end has passed", () => {
  it("says her access ends right away once the bundle length has passed before her program", async () => {
    // arrange
    const user = await renderSettings({ settings: WAITING_PAST_PAID_THROUGH });

    // act
    const row = cancellationRow();

    // assert
    expect(within(row).getByText(ENDS_RIGHT_AWAY_LINE)).toBeVisible();
    expect(
      within(row).getByRole("button", { name: "Cancel" }),
    ).toHaveAccessibleDescription(`Cancellation ${ENDS_RIGHT_AWAY_LINE}`);
    await user.click(within(row).getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("dialog", {
      description: ENDS_RIGHT_AWAY_LINE,
      name: "Cancel subscription",
    });
    expect(
      within(dialog).getByRole("button", { name: "Cancel subscription" }),
    ).toBeVisible();
    expect(
      within(dialog).getByRole("button", { name: "Keep my coaching" }),
    ).toBeVisible();
  });

  it("ends her coaching at once and shows no access date", async () => {
    // arrange
    const requests = recordCancellations(cancelledWith("no-refund-ends-now"));
    const loaded: Loaded = {
      settings: WAITING_PAST_PAID_THROUGH,
      ended: false,
    };
    const user = await renderSettings(loaded);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    loaded.ended = true;

    // act
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel subscription",
      }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Ended page" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/access stays until/)).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it("says an Active client that her access ends right away once her paid-through has passed", async () => {
    // arrange
    const user = await renderSettings({ settings: ACTIVE_PAST_PAID_THROUGH });

    // act
    const row = cancellationRow();

    // assert
    expect(within(row).getByText(ENDS_RIGHT_AWAY_LINE)).toBeVisible();
    expect(
      within(row).getByRole("button", { name: "Cancel" }),
    ).toHaveAccessibleDescription(`Cancellation ${ENDS_RIGHT_AWAY_LINE}`);
    await user.click(within(row).getByRole("button", { name: "Cancel" }));
    expect(
      screen.getByRole("dialog", {
        description: ENDS_RIGHT_AWAY_LINE,
        name: "Cancel subscription",
      }),
    ).toBeVisible();
  });

  it("ends an Active client's coaching at once and shows no access date", async () => {
    // arrange
    const requests = recordCancellations(cancelledWith("no-refund-ends-now"));
    const loaded: Loaded = { settings: ACTIVE_PAST_PAID_THROUGH, ended: false };
    const user = await renderSettings(loaded);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    loaded.ended = true;

    // act
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Cancel subscription",
      }),
    );

    // assert
    expect(
      await screen.findByRole("heading", { name: "Ended page" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/access stays until/)).not.toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it.each([
    ["a waiting client", NO_REFUND],
    ["an Active client", ACTIVE_NO_REFUND],
  ])(
    "shows no dated toast when the answer says her coaching ended at once",
    async (_client, settings) => {
      // arrange
      const requests = recordCancellations(cancelledWith("no-refund-ends-now"));
      const user = await renderSettings({ settings });
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      const dialog = screen.getByRole("dialog");

      // act
      await user.click(
        within(dialog).getByRole("button", { name: "Cancel subscription" }),
      );

      // assert
      await waitFor(() => {
        expect(requests).toHaveLength(1);
      });
      expect(
        await within(dialog).findByRole("button", {
          name: "Cancel subscription",
        }),
      ).toBeEnabled();
      expect(dialog).toBeInTheDocument();
      expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.queryByText(/^Subscription cancelled\. Your access stays until/),
      ).not.toBeInTheDocument();
    },
  );
});

describe("a cancellation the platform refuses", () => {
  it.each([
    [503, { error: "provider-unavailable" }, CANCEL_UNAVAILABLE],
    [404, { error: "not-found" }, CANCEL_UNAVAILABLE],
    [
      409,
      {
        error: "nothing-to-cancel",
        message:
          "This coaching has already ended, so there is nothing to cancel.",
      },
      "This coaching has already ended, so there is nothing to cancel.",
    ],
  ])(
    "keeps the dialog open and says why (%i)",
    async (status, answer, message) => {
      // arrange
      recordCancellations(HttpResponse.json(answer, { status }));
      const user = await renderSettings({ settings: WAITING_REFUNDABLE });
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      // act
      await user.click(
        screen.getByRole("button", { name: "Cancel and get a full refund" }),
      );

      // assert
      const dialog = screen.getByRole("dialog");
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        message,
      );
      expect(
        within(dialog).getByRole("button", {
          name: "Cancel and get a full refund",
        }),
      ).toBeEnabled();
    },
  );

  it("keeps the dialog open and asks her to try again when the request never reaches the server", async () => {
    // arrange
    server.use(http.post(`*${CANCELLATION_URL}`, () => HttpResponse.error()));
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // act
    await user.click(
      screen.getByRole("button", { name: "Cancel and get a full refund" }),
    );

    // assert
    const dialog = screen.getByRole("dialog");
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      CANCEL_UNAVAILABLE,
    );
    expect(
      within(dialog).getByRole("button", {
        name: "Cancel and get a full refund",
      }),
    ).toBeEnabled();
  });

  it("clears the reason once she closes the dialog", async () => {
    // arrange
    recordCancellations(
      HttpResponse.json({ error: "provider-unavailable" }, { status: 503 }),
    );
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(
      screen.getByRole("button", { name: "Cancel and get a full refund" }),
    );
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Keep my coaching" }));

    // act
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    // assert
    expect(
      within(screen.getByRole("dialog")).queryByRole("alert"),
    ).not.toBeInTheDocument();
  });
});

describe("her units", () => {
  it("shows her body weight and height units with a sample in each from her own figures", async () => {
    // arrange, act
    await renderSettings({
      settings: WAITING_REFUNDABLE,
      profile: APPROVED_PROFILE,
    });

    // assert
    const units = screen.getByRole("region", { name: "Units & Measurements" });
    expect(
      within(units).getByRole("radiogroup", { name: "Body weight & loads" }),
    ).toBeInTheDocument();
    expect(
      within(units).getByRole("radio", { name: "Kilograms" }),
    ).toBeChecked();
    expect(
      within(units).getByRole("radio", { name: "Centimetres" }),
    ).toBeChecked();
    expect(within(units).getByText("e.g. 66.1 kg")).toBeInTheDocument();
    expect(within(units).getByText("e.g. 170 cm")).toBeInTheDocument();
    expect(
      within(units).getByText(
        "Saved to your account, so every device shows the same units.",
      ),
    ).toBeInTheDocument();
  });

  it("reads the samples in pounds and feet and inches when she measures that way", async () => {
    // arrange, act
    await renderSettings({
      settings: WAITING_REFUNDABLE,
      clientSettings: { ...APPROVED_SETTINGS, units: IMPERIAL },
      profile: APPROVED_PROFILE,
    });

    // assert
    const units = screen.getByRole("region", { name: "Units & Measurements" });
    expect(within(units).getByRole("radio", { name: "Pounds" })).toBeChecked();
    expect(
      within(units).getByRole("radio", { name: "Feet and inches" }),
    ).toBeChecked();
    expect(within(units).getByText("e.g. 145.7 lb")).toBeInTheDocument();
    expect(within(units).getByText("e.g. 5'7\"")).toBeInTheDocument();
  });

  it("samples a neutral height until her coach holds hers", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    const units = screen.getByRole("region", { name: "Units & Measurements" });
    expect(within(units).getByText("e.g. 165 cm")).toBeInTheDocument();
  });

  it("saves the unit she chooses beside the one she keeps", async () => {
    // arrange
    const saves = recordUnitSaves(() => HttpResponse.json({ status: "saved" }));
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });
    const units = screen.getByRole("region", { name: "Units & Measurements" });

    // act
    await user.click(within(units).getByRole("radio", { name: "Pounds" }));

    // assert
    await waitFor(() =>
      expect(saves).toEqual([{ weightUnit: "lb", heightUnit: "cm" }]),
    );
    await waitFor(() =>
      expect(
        within(units).getByRole("radio", { name: "Pounds" }),
      ).toBeChecked(),
    );
    expect(within(units).getByText("e.g. 145.7 lb")).toBeInTheDocument();
  });

  it("keeps her units and says the change wasn't saved when the save is refused", async () => {
    // arrange
    recordUnitSaves(() =>
      HttpResponse.json({ error: "ended" }, { status: 409 }),
    );
    const user = await renderSettings({ settings: WAITING_REFUNDABLE });
    const units = screen.getByRole("region", { name: "Units & Measurements" });

    // act
    await user.click(
      within(units).getByRole("radio", { name: "Feet and inches" }),
    );

    // assert
    expect(await screen.findByText(UNSAVED)).toBeInTheDocument();
    expect(
      within(units).getByRole("radio", { name: "Centimetres" }),
    ).toBeChecked();
  });
});

describe("her check-ins and contact", () => {
  it("reads her preferred check-in day and channel once her answers are approved", async () => {
    // arrange, act
    await renderSettings({
      settings: WAITING_REFUNDABLE,
      clientSettings: APPROVED_SETTINGS,
      profile: APPROVED_PROFILE,
    });

    // assert
    const preferences = screen.getByRole("region", {
      name: "Check-ins and contact",
    });
    expect(within(preferences).getByText("Check-in day")).toBeInTheDocument();
    expect(
      within(preferences).getByText("The day that suits you for check-ins."),
    ).toBeInTheDocument();
    expect(within(preferences).getByText("Monday")).toBeInTheDocument();
    expect(
      within(preferences).getByText("Where you hear from your coach."),
    ).toBeInTheDocument();
    expect(within(preferences).getByText("Email")).toBeInTheDocument();
  });

  it("says why she can't change them when she asks", async () => {
    // arrange
    const user = await renderSettings({
      settings: WAITING_REFUNDABLE,
      clientSettings: APPROVED_SETTINGS,
      profile: APPROVED_PROFILE,
    });

    // act
    await user.hover(
      screen.getByRole("button", { name: "Why the channel can't be changed" }),
    );

    // assert
    expect(
      await screen.findByText("Your coach changes these for you for now."),
    ).toBeInTheDocument();
  });

  it("leaves them out before her answers are approved", async () => {
    // arrange, act
    await renderSettings({ settings: WAITING_REFUNDABLE });

    // assert
    expect(
      screen.queryByRole("region", { name: "Check-ins and contact" }),
    ).not.toBeInTheDocument();
  });
});

function recordUnitSaves(answer: () => Response): unknown[] {
  const saves: unknown[] = [];

  server.use(
    http.put(UNIT_PREFERENCE_URL, async ({ request }) => {
      const preference = await request.json();
      saves.push(preference);
      const response = answer();

      if (response.status < 400) {
        storedClientSettings = {
          ...(storedClientSettings ?? SUBMITTED_SETTINGS),
          units: preference as ClientSettingsView["units"],
        };
      }

      return response;
    }),
  );

  return saves;
}

function paymentMethodRow(): HTMLElement {
  const row = within(screen.getByRole("region", { name: "Subscription" }))
    .getByText("Payment method")
    .closest("[data-testid='subscription-payment-method']");

  if (!(row instanceof HTMLElement)) {
    throw new Error("No payment method row");
  }

  return row;
}

function readerIsIn(timeZone: string) {
  const actual = new Intl.DateTimeFormat().resolvedOptions();

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
    ...actual,
    timeZone,
  });
}

const ANSWERED_ACCESS_ENDS: Record<OfferedCancellation, string> = {
  "full-refund": "2026-10-03T09:00:00.000Z",
  "no-refund": "2026-12-28T09:00:00.000Z",
  "no-refund-ends-now": "2027-01-05T09:00:00.000Z",
};

function cancelledWith(rule: OfferedCancellation) {
  return HttpResponse.json({
    status: "cancelled",
    rule,
    accessEndsAt: ANSWERED_ACCESS_ENDS[rule],
    refundDue: rule === "full-refund",
  });
}

function planRow(): HTMLElement {
  const row = within(screen.getByRole("region", { name: "Subscription" }))
    .getByText("3 months of coaching")
    .closest("[data-testid='subscription-plan']");

  if (!(row instanceof HTMLElement)) {
    throw new Error("No plan row");
  }

  return row;
}

function cancellationRow(): HTMLElement {
  const row = within(screen.getByRole("region", { name: "Subscription" }))
    .getByText("Cancellation")
    .closest("[data-testid='subscription-cancellation']");

  if (!(row instanceof HTMLElement)) {
    throw new Error("No cancellation row");
  }

  return row;
}

function recordCancellations(response: Response): string[] {
  const requests: string[] = [];

  server.use(
    http.post(`*${CANCELLATION_URL}`, ({ request }) => {
      requests.push(request.method);

      return response.clone();
    }),
  );

  return requests;
}

async function renderSettings(options: {
  settings: ClientSettings;
  clientSettings?: ClientSettingsView;
  profile?: OwnClientProfileView;
  ended?: boolean;
  entry?: string;
  waitFor?: () => Promise<unknown>;
}) {
  const user = userEvent.setup();
  const loaded = options;
  storedClientSettings = options.clientSettings ?? SUBMITTED_SETTINGS;
  const router = createMemoryRouter(
    [
      {
        Component: () => (
          <>
            <SettingsRoute />
            <Toaster />
          </>
        ),
        loader: () => {
          if (loaded.ended) {
            throw redirect(CLIENT_ENDED_PATH);
          }

          return {
            clientSettings: storedClientSettings ?? SUBMITTED_SETTINGS,
            profile: loaded.profile ?? SUBMITTED_PROFILE,
            subscription: loaded.settings,
          };
        },
        path: CLIENT_SETTINGS_PATH,
      },
      {
        Component: () => <h1>Ended page</h1>,
        path: CLIENT_ENDED_PATH,
      },
      {
        action: frameworkModeAction(cancelSubscription),
        path: CANCELLATION_URL,
      },
      {
        action: frameworkModeAction(saveUnitPreference),
        path: CLIENT_PROFILE_API_PATHS.unitPreference,
      },
    ],
    { initialEntries: [options.entry ?? CLIENT_SETTINGS_PATH] },
  );

  render(<RouterProvider router={router} />);
  await (options.waitFor?.() ??
    screen.findByRole("region", { name: "Subscription" }));

  return user;
}
