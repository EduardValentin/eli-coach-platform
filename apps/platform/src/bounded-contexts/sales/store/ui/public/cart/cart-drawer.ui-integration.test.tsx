// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EMAIL_SUBADDRESS_REFUSED_MESSAGE } from "~/shared/submission-checks/email-address-copy";
import { STORE_MARKETING_CONSENT } from "~/bounded-contexts/legal/public";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { useState } from "react";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";

import {
  RECORDING_BLOCK,
  RECORDING_MASK,
} from "~/shared/visitor-analytics/recording-marks";
import { sendVisitorEvent } from "~/shared/visitor-analytics/visitor-events";
import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { requiredName } from "~test-support/index";

import { clientAction as acquireResources } from "~/bounded-contexts/sales/store/adapters/inbound/http/acquisitions/acquisitions";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

import type { StoreProduct } from "~/bounded-contexts/sales/store/public/store";
import type { StoreCurrency } from "~/bounded-contexts/sales/store/public/store-currency";

import { STORE_CART_STORAGE_KEY } from "./cart";
import { StoreCartProvider, useStoreCart } from "./cart-provider";
import { StoreCartButton, StoreCartDrawer } from "./cart-drawer";
import {
  storeAcquisitionsApiUrl,
  STORE_ACQUISITIONS_API_PATH,
  storeCatalogApiUrl,
} from "../api-client";

vi.mock("~/shared/visitor-analytics/visitor-events", () => ({
  sendVisitorEvent: vi.fn(),
}));

const server = setupServer();

beforeAll(() => {
  class ResizeObserverStub {
    disconnect() {}
    observe() {}
    unobserve() {}
  }

  globalThis.ResizeObserver = ResizeObserverStub;
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  delete window.turnstile;
  localStorage.clear();
  vi.mocked(sendVisitorEvent).mockClear();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});

describe("StoreCartButton", () => {
  it("stays out of the bar until the visitor has something in the cart", async () => {
    // arrange
    const user = userEvent.setup();
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    const emptyCartButton = screen.queryByRole("button", { name: /^Cart,/ });

    // act
    await user.click(screen.getByRole("button", { name: "Add test resource" }));
    await screen.findByRole("dialog", { name: "Your cart" });
    await user.keyboard("{Escape}");

    // assert
    expect(emptyCartButton).toBeNull();
    expect(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    ).toBeInTheDocument();
  });

  it("keeps each cover out of the accessibility tree because the title is announced beside it", async () => {
    // arrange
    const user = userEvent.setup();
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(screen.getByRole("button", { name: "Add test resource" }));
    const drawer = await screen.findByRole("dialog", { name: "Your cart" });

    // assert
    expect(within(drawer).queryByRole("img")).not.toBeInTheDocument();
    expect(within(drawer).getAllByText(createProduct().title)).toHaveLength(1);
  });

  it("leaves the bar again once the last product is removed", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await user.click(
      await within(dialog).findByRole("button", {
        name: /^Remove .* from cart$/,
      }),
    );

    // assert
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /^Cart,/ })).toBeNull();
    });
  });
});

describe("StoreCartDrawer", () => {
  it("keeps the saved cart available when the live catalog cannot load", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json(
          {
            error: {
              code: "server_error",
              message: "The store is temporarily unavailable.",
            },
            success: false,
          },
          { status: 503 },
        ),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    const catalogError = await within(dialog).findByRole("alert");
    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    // assert
    expect(catalogError).toHaveTextContent(
      "Your cart is temporarily unavailable.",
    );
    expect(
      screen.getByRole("button", { name: "Cart, 1 item" }),
    ).toBeInTheDocument();
  });

  it("restores focus to the control that opened the cart after keyboard dismissal", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    const cartButton = await screen.findByRole("button", {
      name: "Cart, 1 item",
    });
    await user.click(cartButton);
    await screen.findByRole("dialog", { name: "Your cart" });

    // act
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cartButton).toHaveFocus();
  });

  it("restores focus to the persistent cart control when the opener disappears", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    const cartButton = await screen.findByRole("button", {
      name: "Cart, 1 item",
    });

    // act
    await user.click(
      screen.getByRole("button", {
        name: "Open cart from disappearing control",
      }),
    );
    await screen.findByRole("dialog", { name: "Your cart" });
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cartButton).toHaveFocus();
  });

  it("sends focus to the main landmark when emptying the cart removes every opener", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await user.click(
      await within(dialog).findByRole("button", {
        name: /^Remove .* from cart$/,
      }),
    );
    await user.keyboard("{Escape}");

    // assert
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Cart,/ })).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole("main", { name: "Store" })).toHaveFocus();
    });
  });

  it("puts focus on Close when the cart reopens after a cancelled payment", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const loadedDialog = await screen.findByRole("dialog", {
      name: "Your cart",
    });
    await within(loadedDialog).findByText("Hormone Harmony");
    await user.keyboard("{Escape}");

    // act
    await user.click(
      screen.getByRole("button", { name: "Return from a cancelled payment" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Payment not completed. Your cart is saved.",
    );
    expect(within(dialog).getByText("Hormone Harmony")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus();
  });

  it("marks the email and the terms as required and the marketing consent as optional", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });

    // act
    await continueToAcquisitionDetails(dialog, user);

    // assert
    expect(emailField(dialog)).toBeInTheDocument();
    expect(termsCheckbox(dialog)).toBeInTheDocument();
    expect(
      within(dialog).getByRole("checkbox", {
        name: "Keep me posted about new plans, guides, and offers.",
      }),
    ).toBeInTheDocument();
  });

  it("leaves product names, prices and the total readable by analytics", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(createPlans().map((plan) => plan.slug));
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: createPlans(),
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 2 items" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    const readableInCart = [
      await within(dialog).findByText("30-Day Fat Loss Plan"),
      within(dialog).getByText("€39.00"),
      within(dialog).getByText("€88.00"),
    ].map(isReadableByAnalytics);
    await continueToAcquisitionDetails(dialog, user);

    // assert
    expect(readableInCart).toEqual([true, true, true]);
    for (const text of ["30-Day Fat Loss Plan", "€39.00", "€88.00"]) {
      expect(isReadableByAnalytics(within(dialog).getByText(text))).toBe(true);
    }
    const checkboxes = within(dialog).getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(3);
    expect(checkboxes.every(isBlocked)).toBe(true);
  });

  it("hides the email, the consents and the bot check from analytics", async () => {
    // arrange
    const user = userEvent.setup();
    window.turnstile = {
      execute: () => {},
      remove: () => {},
      render: (container) => {
        container.append(
          Object.assign(document.createElement("input"), { type: "hidden" }),
        );

        return "cart-turnstile-widget";
      },
      reset: () => {},
    };
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart({
      botDetection: { provider: "turnstile", siteKey: "cart-site-key" },
    });
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });

    // act
    await continueToAcquisitionDetails(dialog, user);
    await user.click(termsCheckbox(dialog));

    // assert
    const personalPart = emailField(dialog).closest(`.${RECORDING_MASK}`);
    expect(personalPart).toContainElement(termsCheckbox(dialog));
    const checkboxes = dialog.querySelectorAll(
      '[role="checkbox"], input[type="checkbox"]',
    );
    expect(checkboxes).toHaveLength(4);
    expect(Array.from(checkboxes).every(isBlocked)).toBe(true);
    await waitFor(() => {
      expect(dialog.querySelectorAll('input[type="hidden"]')).toHaveLength(1);
    });
    expect(
      Array.from(dialog.querySelectorAll('input[type="hidden"]')).every(
        isBlocked,
      ),
    ).toBe(true);
    expect(isBlocked(within(dialog).getByTestId("bot-detection-widget"))).toBe(
      true,
    );
  });

  it("ticks the terms when the visitor clicks their statement", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);

    // act
    await user.click(within(dialog).getByText(/^I agree to the/));

    // assert
    expect(termsCheckbox(dialog)).toBeChecked();
  });

  it("delivers the selected resources and clears the cart only after accepted delivery", async () => {
    // arrange
    const user = userEvent.setup();
    const submittedForm = { current: null as FormData | null };
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), async ({ request }) => {
        submittedForm.current = await request.formData();

        return HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(within(dialog).queryByText("Total")).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("Free", { exact: true }),
    ).toBeInTheDocument();
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    expect(
      within(dialog).getByRole("link", { name: "Terms & Conditions" }),
    ).toHaveAttribute("href", "/terms");
    await user.click(termsCheckbox(dialog));
    await user.click(
      within(dialog).getByRole("checkbox", {
        name: STORE_MARKETING_CONSENT,
      }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );

    // assert
    expect(
      await within(dialog).findByRole("heading", {
        name: "Check your inbox",
      }),
    ).toBeInTheDocument();
    expect(submittedForm.current?.get("email")).toBe("woman@example.com");
    expect(submittedForm.current?.get("productSlugs")).toBe(
      JSON.stringify(["hormone-harmony"]),
    );
    expect(submittedForm.current?.get("termsAccepted")).toBe("true");
    expect(submittedForm.current?.get("marketingConsent")).toBe("true");
    expect(submittedForm.current?.get("cf-turnstile-response")).toBe(
      "static-store-token",
    );
    await waitFor(() => {
      expect(readStoredProductSlugs()).toEqual([]);
    });
  });

  it("reports one free request with the requested products once a declined send is accepted", async () => {
    // arrange
    const user = userEvent.setup();
    let answer: "declined" | "accepted" = "declined";
    seedCart(["sleep-guide", "hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [
            createProduct(),
            { ...createProduct(), slug: "sleep-guide", title: "Sleep guide" },
          ],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () =>
        answer === "accepted"
          ? HttpResponse.json({ success: true }, { status: 201 })
          : HttpResponse.json(
              {
                error: { code: "server_error", message: "Not delivered." },
                success: false,
              },
              { status: 500 },
            ),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 2 items" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));
    const send = within(dialog).getByRole("button", {
      name: "Send my resources",
    });

    // act
    await user.click(send);
    await within(dialog).findByRole("alert");
    const eventsAfterDecline = vi.mocked(sendVisitorEvent).mock.calls.length;
    answer = "accepted";
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    await within(dialog).findByRole("heading", { name: "Check your inbox" });

    // assert
    expect(eventsAfterDecline).toBe(0);
    expect(sendVisitorEvent).toHaveBeenCalledExactlyOnceWith({
      name: "Free resources requested",
      data: { products: "hormone-harmony,sleep-guide" },
    });
  });

  it("keeps the cart and details for retry when the delivery cooldown declines the request", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () =>
        HttpResponse.json(
          {
            error: {
              code: "rate_limited_cooldown",
              message: "Unable to deliver store resources.",
            },
            success: false,
          },
          { status: 429 },
        ),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );

    // assert
    expect(
      await within(dialog).findByText(
        "Requests are limited to one per minute. Your selections are saved — please wait a moment and try again.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("heading", { name: "Check your inbox" }),
    ).not.toBeInTheDocument();
    expect(emailField(dialog)).toHaveValue("woman@example.com");
    expect(readStoredProductSlugs()).toEqual(["hormone-harmony"]);
  });

  it("names the terms problem on their checkbox when she unticks them after a declined send", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () =>
        HttpResponse.json(
          {
            error: {
              code: "rate_limited_cooldown",
              message: "Unable to deliver store resources.",
            },
            success: false,
          },
          { status: 429 },
        ),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );
    await within(dialog).findByText(/Requests are limited to one per minute/);

    // act
    await user.click(termsCheckbox(dialog));
    await user.tab();

    // assert
    expect(termsCheckbox(dialog)).toHaveAccessibleDescription(
      "Accept the Terms & Conditions to continue.",
    );
    expect(termsCheckbox(dialog)).toHaveAttribute("aria-invalid", "true");
  });

  it("shows a refused subaddress as the email field's own error, not as a form alert", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () =>
        HttpResponse.json(
          {
            error: {
              code: "email_subaddress_refused",
              message: "Unable to deliver store resources.",
            },
            success: false,
          },
          { status: 400 },
        ),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    const emailInput = emailField(dialog);
    await user.type(emailInput, "woman+guides@example.com");
    await user.click(termsCheckbox(dialog));

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      EMAIL_SUBADDRESS_REFUSED_MESSAGE,
    );
    expect(within(dialog).getAllByRole("alert")).toHaveLength(1);
    expect(emailInput).toHaveAccessibleDescription(
      EMAIL_SUBADDRESS_REFUSED_MESSAGE,
    );
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => {
      expect(emailInput).toHaveFocus();
    });
    expect(emailInput).toHaveValue("woman+guides@example.com");
    expect(readStoredProductSlugs()).toEqual(["hormone-harmony"]);
  });

  it("clears the email validation error once the email becomes valid", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.click(termsCheckbox(dialog));
    const emailInput = emailField(dialog);
    await user.type(emailInput, "not-an-email");

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );
    const emailError = await within(dialog).findByRole("alert");

    // assert
    expect(emailError).toHaveTextContent("Enter a valid email address.");
    await user.clear(emailInput);
    await user.type(emailInput, "woman@example.com");
    expect(emailError).not.toBeInTheDocument();
  });

  it("keeps acquisition submission disabled until the required fields are complete", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    const submitButton = within(dialog).getByRole("button", {
      name: "Send my resources",
    });

    // act
    const emailInput = emailField(dialog);

    // assert
    expect(submitButton).toBeDisabled();
    await user.type(emailInput, "woman@example.com");
    expect(submitButton).toBeDisabled();
    await user.click(termsCheckbox(dialog));
    expect(submitButton).toBeEnabled();
  });

  it("preserves the cart and form after delivery is unavailable", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () =>
        HttpResponse.json(
          {
            error: {
              code: "delivery_unavailable",
              message: "Unable to deliver store resources.",
            },
            success: false,
          },
          { status: 503 },
        ),
      ),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "couldn't send your resources",
    );
    expect(emailField(dialog)).toHaveValue("woman@example.com");
    expect(readStoredProductSlugs()).toEqual(["hormone-harmony"]);
  });

  it.each([
    {
      failure: "the server refuses the request without an answer",
      answer: () => new HttpResponse("Unauthorized", { status: 401 }),
    },
    {
      failure: "the request never reaches the server",
      answer: () => HttpResponse.error(),
    },
  ])(
    "preserves the cart and form and resets bot verification when $failure",
    async ({ answer }) => {
      // arrange
      const user = userEvent.setup();
      let issueToken = (_token: string) => {};
      let challengeResets = 0;
      window.turnstile = {
        execute: () => issueToken("store-token"),
        remove: () => {},
        render: (_container, options) => {
          issueToken = options.callback;

          return "store-turnstile-widget";
        },
        reset: () => {
          challengeResets += 1;
        },
      };
      seedCart(["hormone-harmony"]);
      server.use(
        http.get(storeCatalogApiUrl(), () =>
          HttpResponse.json({
            products: [createProduct()],
            paidProductsOffered: true,
            success: true,
          }),
        ),
        http.post(storeAcquisitionsApiUrl(), answer),
      );
      renderCart({
        botDetection: {
          provider: "turnstile",
          siteKey: "store-test-site-key",
        },
      });
      await user.click(
        await screen.findByRole("button", { name: "Cart, 1 item" }),
      );
      const dialog = await screen.findByRole("dialog", { name: "Your cart" });
      await continueToAcquisitionDetails(dialog, user);
      await user.type(emailField(dialog), "woman@example.com");
      await user.click(termsCheckbox(dialog));

      // act
      await user.click(
        within(dialog).getByRole("button", { name: "Send my resources" }),
      );

      // assert
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "We couldn't send your resources right now. Your cart is saved, so please try again.",
      );
      expect(emailField(dialog)).toHaveValue("woman@example.com");
      expect(readStoredProductSlugs()).toEqual(["hormone-harmony"]);
      await waitFor(() => {
        expect(challengeResets).toBe(1);
      });
    },
  );

  it("shows a retryable error when bot verification cannot complete", async () => {
    // arrange
    const user = userEvent.setup();
    let challengeError = () => {};
    let acquisitionRequests = 0;
    window.turnstile = {
      execute: () => challengeError(),
      remove: () => {},
      render: (_container, options) => {
        challengeError = options["error-callback"];

        return "store-turnstile-widget";
      },
      reset: () => {},
    };
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), () => {
        acquisitionRequests += 1;

        return HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    renderCart({
      botDetection: {
        provider: "turnstile",
        siteKey: "store-test-site-key",
      },
    });
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );

    // assert
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "couldn't verify this request",
    );
    expect(acquisitionRequests).toBe(0);
    expect(emailField(dialog)).toHaveValue("woman@example.com");
    expect(readStoredProductSlugs()).toEqual(["hormone-harmony"]);
  });

  it("freezes acquisition fields while bot verification is pending", async () => {
    // arrange
    const user = userEvent.setup();
    const submittedForm = { current: null as FormData | null };
    let completeChallenge = (_token: string) => {};
    let challengeExecutions = 0;
    window.turnstile = {
      execute: () => {
        challengeExecutions += 1;
      },
      remove: () => {},
      render: (_container, options) => {
        completeChallenge = options.callback;

        return "store-turnstile-widget";
      },
      reset: () => {},
    };
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), async ({ request }) => {
        submittedForm.current = await request.formData();

        return HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    renderCart({
      botDetection: {
        provider: "turnstile",
        siteKey: "store-test-site-key",
      },
    });
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    const email = emailField(dialog);
    const terms = termsCheckbox(dialog);
    const marketing = within(dialog).getByRole("checkbox", {
      name: STORE_MARKETING_CONSENT,
    });
    await user.type(email, "woman@example.com");
    await user.click(terms);
    await user.click(marketing);

    // act
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );
    await user.click(terms);
    await user.click(marketing);
    act(() => {
      completeChallenge("delayed-store-token");
    });

    // assert
    expect(challengeExecutions).toBe(1);
    expect(email).toBeDisabled();
    expect(email).toHaveValue("woman@example.com");
    expect(terms).toBeDisabled();
    expect(terms).toBeChecked();
    expect(marketing).toBeDisabled();
    expect(marketing).toBeChecked();
    expect(
      await within(dialog).findByRole("heading", {
        name: "Check your inbox",
      }),
    ).toBeInTheDocument();
    expect(submittedForm.current?.get("email")).toBe("woman@example.com");
    expect(submittedForm.current?.get("termsAccepted")).toBe("true");
    expect(submittedForm.current?.get("marketingConsent")).toBe("true");
    expect(submittedForm.current?.get("cf-turnstile-response")).toBe(
      "delayed-store-token",
    );
  });

  it("uses a fresh idempotency key for a deliberate retry after an ambiguous response", async () => {
    // arrange
    const user = userEvent.setup();
    const submittedKeys: string[] = [];
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), async ({ request }) => {
        const formData = await request.formData();

        submittedKeys.push(String(formData.get("idempotencyKey")));

        return submittedKeys.length === 1
          ? HttpResponse.json(
              {
                error: {
                  code: "delivery_retryable",
                  message: "Unable to deliver store resources.",
                },
                success: false,
              },
              { status: 500 },
            )
          : HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));
    const submitButton = within(dialog).getByRole("button", {
      name: "Send my resources",
    });

    // act
    await user.click(submitButton);
    await within(dialog).findByRole("alert");
    await user.click(submitButton);

    // assert
    expect(
      await within(dialog).findByRole("heading", {
        name: "Check your inbox",
      }),
    ).toBeInTheDocument();
    expect(submittedKeys).toHaveLength(2);
    expect(submittedKeys[1]).not.toBe(submittedKeys[0]);
  });

  it("uses a fresh idempotency key for a later deliberate acquisition", async () => {
    // arrange
    const user = userEvent.setup();
    const submittedKeys: string[] = [];
    seedCart(["hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
      http.post(storeAcquisitionsApiUrl(), async ({ request }) => {
        const formData = await request.formData();

        submittedKeys.push(String(formData.get("idempotencyKey")));

        return HttpResponse.json({ success: true }, { status: 201 });
      }),
    );
    renderCart();
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    let dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    await user.type(emailField(dialog), "woman@example.com");
    await user.click(termsCheckbox(dialog));
    await user.click(
      within(dialog).getByRole("checkbox", {
        name: STORE_MARKETING_CONSENT,
      }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Send my resources" }),
    );
    await within(dialog).findByRole("heading", {
      name: "Check your inbox",
    });
    await user.click(within(dialog).getByRole("button", { name: "Close" }));

    // act
    await user.click(screen.getByRole("button", { name: "Add test resource" }));
    dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await continueToAcquisitionDetails(dialog, user);
    const terms = termsCheckbox(dialog);
    const marketingCheckbox = within(dialog).getByRole("checkbox", {
      name: STORE_MARKETING_CONSENT,
    });
    const submitButton = within(dialog).getByRole("button", {
      name: "Send my resources",
    });
    expect(terms).not.toBeChecked();
    expect(marketingCheckbox).not.toBeChecked();
    expect(submitButton).toBeDisabled();
    await user.click(terms);
    await user.click(submitButton);

    // assert
    await waitFor(() => {
      expect(submittedKeys).toHaveLength(2);
    });
    expect(submittedKeys[1]).not.toBe(submittedKeys[0]);
  });
});

describe("StoreCartDrawer with plans", () => {
  it("prices each plan, tags the free resource and totals the cart in euros", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["fat-loss-plan", "hormone-harmony", "bigger-glutes-plan"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [...createPlans(), createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 3 items" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    const lines = await within(dialog).findAllByRole("listitem");
    expect(within(lines[0]!).getByText("€39.00")).toBeInTheDocument();
    expect(within(lines[1]!).getByText("Free")).toBeInTheDocument();
    expect(within(lines[2]!).getByText("€49.00")).toBeInTheDocument();
    expect(within(dialog).getByRole("term")).toHaveTextContent("Total");
    expect(within(dialog).getByRole("definition")).toHaveTextContent("€88.00");
  });

  it("prices the lines and the total in dollars when she shops in dollars", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["fat-loss-plan", "bigger-glutes-plan"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: createPlans(),
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart({ savedCurrency: "USD" });

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 2 items" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(await within(dialog).findByText("$45.00")).toBeInTheDocument();
    expect(within(dialog).getByText("$55.00")).toBeInTheDocument();
    expect(within(dialog).getByRole("definition")).toHaveTextContent("$100.00");
    expect(within(dialog).queryByText(/€/)).not.toBeInTheDocument();
  });

  it("invites a plan or a free resource while the cart is empty", async () => {
    // arrange
    const user = userEvent.setup();
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderCart();
    await user.click(screen.getByRole("button", { name: "Add test resource" }));
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });

    // act
    await user.click(
      await within(dialog).findByRole("button", {
        name: "Remove Hormone Harmony from cart",
      }),
    );

    // assert
    expect(
      within(dialog).getByText(
        "Add a plan or a free resource from the store to get started.",
      ),
    ).toBeInTheDocument();
  });
});

describe("StoreCartDrawer while paid products are not offered", () => {
  it("drops a saved paid item once the catalog no longer offers it", async () => {
    // arrange
    const user = userEvent.setup();
    seedCart(["fat-loss-plan", "hormone-harmony"]);
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          paidProductsOffered: false,
          products: [createProduct()],
          success: true,
        }),
      ),
    );
    renderCart();

    // act
    await user.click(
      await screen.findByRole("button", { name: /^Cart, \d items?$/ }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await waitFor(() =>
      expect(within(dialog).getAllByRole("listitem")).toHaveLength(1),
    );
    expect(
      within(dialog.querySelector("li")!).getByText("Hormone Harmony"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText(/[€$]/)).not.toBeInTheDocument();
  });
});

function renderCart(options?: {
  botDetection?: BotDetectionConfig;
  savedCurrency?: StoreCurrency;
}) {
  const router = createMemoryRouter([
    {
      Component: () => (
        <StoreCartProvider savedCurrency={options?.savedCurrency ?? "EUR"}>
          <StoreCartButton />
          <StoreCartTestControls />
          <CancelledPaymentReturnTestControl />
          <DisappearingStoreCartTestControl />
          {/* The drawer falls back to the page's main landmark when the cart
              empties and every opener is gone, so the harness has to have one. */}
          <main aria-label="Store" tabIndex={-1} />
          <StoreCartDrawer
            botDetection={
              options?.botDetection ?? {
                provider: "static",
                token: "static-store-token",
              }
            }
          />
        </StoreCartProvider>
      ),
      path: "/",
    },
    {
      loader: () => fetch(storeCatalogApiUrl()),
      path: storeCatalogApiUrl(),
    },
    {
      action: frameworkModeAction(acquireResources),
      path: STORE_ACQUISITIONS_API_PATH,
    },
  ]);

  return render(<RouterProvider router={router} />);
}

function isBlocked(element: Element): boolean {
  return element.closest(`.${RECORDING_BLOCK}`) !== null;
}

function isReadableByAnalytics(element: Element): boolean {
  return !isBlocked(element) && element.closest(`.${RECORDING_MASK}`) === null;
}

async function continueToAcquisitionDetails(
  dialog: HTMLElement,
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.click(
    await within(dialog).findByRole("button", { name: "Continue" }),
  );
}

function emailField(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("textbox", {
    name: requiredName("Email address"),
  });
}

function termsCheckbox(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole("checkbox", {
    name: requiredName("I agree to the Terms & Conditions."),
  });
}

function DisappearingStoreCartTestControl() {
  const addProduct = useStoreCart((cart) => cart.addProduct);
  const openCartFrom = useStoreCart((cart) => cart.openCartFrom);
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) {
    return null;
  }

  return (
    <button
      onClick={(event) => {
        addProduct("hormone-harmony");
        openCartFrom(event.currentTarget);
        setIsVisible(false);
      }}
      type="button"
    >
      Open cart from disappearing control
    </button>
  );
}

function CancelledPaymentReturnTestControl() {
  const openCartAfterCancelledPayment = useStoreCart(
    (cart) => cart.openCartAfterCancelledPayment,
  );

  return (
    <button onClick={openCartAfterCancelledPayment} type="button">
      Return from a cancelled payment
    </button>
  );
}

function StoreCartTestControls() {
  const addProduct = useStoreCart((cart) => cart.addProduct);
  const openCartFrom = useStoreCart((cart) => cart.openCartFrom);

  return (
    <button
      onClick={(event) => {
        addProduct("hormone-harmony");
        openCartFrom(event.currentTarget);
      }}
      type="button"
    >
      Add test resource
    </button>
  );
}

function seedCart(productSlugs: readonly string[]) {
  localStorage.setItem(
    STORE_CART_STORAGE_KEY,
    JSON.stringify({ productSlugs, version: 1 }),
  );
}

function readStoredProductSlugs(): readonly string[] {
  return JSON.parse(localStorage.getItem(STORE_CART_STORAGE_KEY)!).productSlugs;
}

function createPlans(): readonly StoreProduct[] {
  return [
    {
      ...createProduct(),
      price: { ronCents: 19900, eurCents: 3900, usdCents: 4500 },
      slug: "fat-loss-plan",
      title: "30-Day Fat Loss Plan",
    },
    {
      ...createProduct(),
      price: { ronCents: 24900, eurCents: 4900, usdCents: 5500 },
      slug: "bigger-glutes-plan",
      title: "30-Day Bigger Glutes Plan",
    },
  ];
}

function createProduct(): StoreProduct {
  return {
    cardSummary: "A practical cycle-aware guide.",
    cover: {
      alt: "Hormone Harmony guide cover",
      url: "/api/store/covers/hormone-harmony.webp",
    },
    creatorName: "Eli",
    detailDescription: "Phase-by-phase nutrition guidance.",
    goals: [{ displayOrder: 3, label: "Wellness", slug: "wellness" }],
    includedItems: ["Phase-by-phase guidance"],
    price: null,
    slug: "hormone-harmony",
    title: "Hormone Harmony",
    types: [{ displayOrder: 3, label: "E-Books", slug: "e-books" }],
  };
}
