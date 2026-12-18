// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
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
import { configureAxe } from "vitest-axe";

import CatalogRoute, {
  ErrorBoundary as CatalogErrorBoundary,
  shouldRevalidate,
} from "./catalog-page";
import type { StoreProduct } from "~/bounded-contexts/sales/store/public/store";

import { STORE_CART_STORAGE_KEY } from "../cart/cart";
import { STORE_CHECKOUT_DETAILS_STORAGE_KEY } from "../cart/cart-storage";
import { StoreCartProvider } from "../cart/cart-provider";
import { StoreCartButton, StoreCartDrawer } from "../cart/cart-drawer";
import { storeCatalogApiUrl } from "../api-client";
import {
  STORE_CURRENCY_COOKIE_NAME,
  type StoreCurrency,
} from "~/bounded-contexts/sales/store/public/store-currency";

const server = setupServer();
const axe = configureAxe({
  rules: {
    "color-contrast": { enabled: false },
  },
});

beforeAll(() => {
  class ResizeObserverStub {
    disconnect() {}
    observe() {}
    unobserve() {}
  }

  class IntersectionObserverStub {
    disconnect() {}
    observe() {}
    takeRecords() {
      return [];
    }
    unobserve() {}
  }

  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
  globalThis.ResizeObserver = ResizeObserverStub;
  globalThis.IntersectionObserver =
    IntersectionObserverStub as unknown as typeof IntersectionObserver;
  server.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  document.cookie = `${STORE_CURRENCY_COOKIE_NAME}=; Path=/; Max-Age=0`;
  server.resetHandlers();
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});

describe("store catalog", () => {
  it("shows a free-only catalog without a plans section", async () => {
    // arrange
    const products = [createProduct()];

    // act
    renderStore({ products });

    // assert
    const freeResources = await screen.findByRole("region", {
      name: "Free resources",
    });
    expect(
      within(freeResources).getByRole("heading", {
        level: 3,
        name: "Hormone Harmony",
      }),
    ).toBeInTheDocument();
    expect(
      within(freeResources).getByRole("button", {
        name: "Get Hormone Harmony for free",
      }),
    ).toBeInTheDocument();
    expect(within(freeResources).getByText("Free")).toBeInTheDocument();
    expect(within(freeResources).queryByText(/[€$]/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: /filter by/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Plans" }),
    ).not.toBeInTheDocument();
  });

  it("lists priced plans in euros above the free resources", async () => {
    // arrange
    const products = [createProduct(), createPlan()];

    // act
    renderStore({ products });

    // assert
    const plans = await screen.findByRole("region", { name: "Plans" });
    const freeResources = screen.getByRole("region", {
      name: "Free resources",
    });
    expect(
      plans.compareDocumentPosition(freeResources) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(plans).getByRole("heading", {
        level: 3,
        name: "30-Day Fat Loss Plan",
      }),
    ).toBeInTheDocument();
    expect(within(plans).getByText("€39.00")).toBeInTheDocument();
    expect(
      within(plans).getByRole("button", {
        name: "Add 30-Day Fat Loss Plan to cart",
      }),
    ).toBeInTheDocument();
    expect(within(freeResources).queryByText(/[€$]/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Currency" }),
    ).toHaveTextContent("EUR");
  });

  it("offers the store's currencies in a dropdown named Currency", async () => {
    // arrange
    const user = userEvent.setup();
    renderStore({ products: [createPlan()] });

    // act
    const currency = await screen.findByRole("combobox", { name: "Currency" });
    await user.click(currency);

    // assert
    expect(currency).toHaveTextContent("EUR");
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual(["RON · lei", "EUR · €", "USD · $"]);
    expect(
      screen.queryByRole("radiogroup", { name: "Currency" }),
    ).not.toBeInTheDocument();
  });

  it("changes every price when a currency is chosen from the keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    renderStore({ products: [createPlan()] });
    const currency = await screen.findByRole("combobox", { name: "Currency" });
    while (document.activeElement !== currency) {
      await user.tab();
    }

    // act
    await user.keyboard("{Enter}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");

    // assert
    expect(await screen.findByText("$45.00")).toBeInTheDocument();
    expect(screen.queryByText("€39.00")).not.toBeInTheDocument();
  });

  it("switches every plan to dollars and remembers the choice in a cookie", async () => {
    // arrange
    const user = userEvent.setup();
    const products = [
      createPlan(),
      {
        ...createPlan(),
        price: { ronCents: 24900, eurCents: 4900, usdCents: 5500 },
        slug: "bigger-glutes-plan",
        title: "30-Day Bigger Glutes Plan",
      },
    ];
    renderStore({ products });

    // act
    await chooseCurrency(user, "USD · $");

    // assert
    expect(screen.getByText("$45.00")).toBeInTheDocument();
    expect(screen.getByText("$55.00")).toBeInTheDocument();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Currency" }),
    ).toHaveTextContent("USD");
    expect(document.cookie).toContain(`${STORE_CURRENCY_COOKIE_NAME}=USD`);
  });

  it("shows a plan's lei price once lei is chosen", async () => {
    // arrange
    const user = userEvent.setup();
    renderStore({ products: [createPlan()] });

    // act
    await chooseCurrency(user, "RON · lei");

    // assert
    expect(screen.getByText("199.00 lei")).toBeInTheDocument();
    expect(screen.queryByText(/[€$]/)).not.toBeInTheDocument();
  });

  it("totals the cart in lei", async () => {
    // arrange
    const user = userEvent.setup();
    const products = [
      createPlan(),
      {
        ...createPlan(),
        price: { ronCents: 24900, eurCents: 4900, usdCents: 5500 },
        slug: "bigger-glutes-plan",
        title: "30-Day Bigger Glutes Plan",
      },
    ];
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products,
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    localStorage.setItem(
      STORE_CART_STORAGE_KEY,
      JSON.stringify({
        productSlugs: ["fat-loss-plan", "bigger-glutes-plan"],
        version: 1,
      }),
    );
    renderStore({ products });
    await chooseCurrency(user, "RON · lei");

    // act
    await user.click(
      await screen.findByRole("button", { name: "Cart, 2 items" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(await within(dialog).findByRole("definition")).toHaveTextContent(
      "448.00 lei",
    );
    expect(within(dialog).queryByText(/[€$]/)).not.toBeInTheDocument();
  });

  it("reprices the open cart when the visitor switches currency", async () => {
    // arrange
    const user = userEvent.setup();
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createPlan()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderStore({ products: [createPlan()] });
    await chooseCurrency(user, "USD · $");

    // act
    await user.click(
      screen.getByRole("button", { name: "Add 30-Day Fat Loss Plan to cart" }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(await within(dialog).findByRole("definition")).toHaveTextContent(
      "$45.00",
    );
    expect(within(dialog).queryByText(/€/)).not.toBeInTheDocument();
  });

  it("starts in the currency the visitor chose before", async () => {
    // arrange
    const products = [createPlan()];

    // act
    renderStore({ savedCurrency: "USD", products });

    // assert
    expect(await screen.findByText("$45.00")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Currency" }),
    ).toHaveTextContent("USD");
  });

  it("shows euros to a first-time visitor whose timezone is in Europe outside Romania", async () => {
    // arrange
    const products = [createPlan()];
    mockBrowserTimeZone("Europe/Berlin");

    // act
    renderStore({ savedCurrency: null, products });

    // assert
    expect(await screen.findByText("€39.00")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Currency" }),
    ).toHaveTextContent("EUR");
  });

  it("offers no currency switch while the catalog is empty", async () => {
    // arrange
    const products: readonly ReturnType<typeof createProduct>[] = [];

    // act
    renderStore({ products });

    // assert
    await screen.findByRole("heading", {
      level: 2,
      name: "The store is getting ready",
    });
    expect(
      screen.queryByRole("combobox", { name: "Currency" }),
    ).not.toBeInTheDocument();
  });

  it("moves a free resource into the plans once it is priced", async () => {
    // arrange
    const catalog = { products: [createProduct()] };
    const { router } = renderStore({ catalog });
    await screen.findByRole("region", { name: "Free resources" });
    catalog.products = [
      {
        ...createProduct(),
        price: { ronCents: 9500, eurCents: 1900, usdCents: 2200 },
      },
    ];

    // act
    await act(() => router.revalidate());

    // assert
    const plans = await screen.findByRole("region", { name: "Plans" });
    expect(
      within(plans).getByRole("heading", { level: 3, name: "Hormone Harmony" }),
    ).toBeInTheDocument();
    expect(within(plans).getByText("€19.00")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Free resources" }),
    ).not.toBeInTheDocument();
  });

  it("adds a plan to the cart from its card", async () => {
    // arrange
    const user = userEvent.setup();
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createPlan()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );
    renderStore({ products: [createPlan()] });

    // act
    await user.click(
      await screen.findByRole("button", {
        name: "Add 30-Day Fat Loss Plan to cart",
      }),
    );

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(
      await within(dialog).findByText("30-Day Fat Loss Plan"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        hidden: true,
        name: "30-Day Fat Loss Plan is in your cart",
      }),
    ).toBeInTheDocument();
  });

  it("distinguishes an empty live catalog from a loading or error state", async () => {
    // arrange
    const products: readonly ReturnType<typeof createProduct>[] = [];

    // act
    renderStore({ products });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "The store is getting ready",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("prunes saved resources missing from the server-rendered catalog after hydration", async () => {
    // arrange
    localStorage.setItem(
      STORE_CART_STORAGE_KEY,
      JSON.stringify({
        productSlugs: ["hormone-harmony", "removed-guide"],
        version: 1,
      }),
    );

    // act
    renderStore({ products: [createProduct()] });

    // assert
    expect(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORE_CART_STORAGE_KEY)!)).toEqual({
      productSlugs: ["hormone-harmony"],
      version: 1,
    });
  });

  it("shows a recoverable catalog error while keeping the public page available", async () => {
    // arrange
    const catalogError = new Response("The store is temporarily unavailable.", {
      status: 503,
    });

    // act
    renderStore({ catalogError });

    // assert
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The store is temporarily unavailable",
    );
    expect(screen.getByRole("link", { name: "Return home" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("has no obvious accessibility violations with a live catalog", async () => {
    // arrange
    const products = [createProduct()];

    // act
    const { baseElement } = renderStore({ products });
    await screen.findByRole("heading", {
      level: 2,
      name: "Free resources",
    });
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("has no obvious accessibility violations in the open acquisition drawer", async () => {
    // arrange
    const user = userEvent.setup();
    localStorage.setItem(
      STORE_CART_STORAGE_KEY,
      JSON.stringify({
        productSlugs: ["hormone-harmony"],
        version: 1,
      }),
    );
    server.use(
      http.get(storeCatalogApiUrl(), () =>
        HttpResponse.json({
          products: [createProduct()],
          paidProductsOffered: true,
          success: true,
        }),
      ),
    );

    // act
    const { baseElement } = renderStore({ products: [createProduct()] });
    await user.click(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await user.click(
      await within(dialog).findByRole("button", { name: "Continue" }),
    );
    const results = await axe(baseElement);

    // assert
    expect(
      within(dialog).getByRole("heading", { name: "Almost there" }),
    ).toBeInTheDocument();
    expect(results.violations).toEqual([]);
  });

  it("offers one filter row per dimension, in taxonomy order and led by All", async () => {
    // arrange
    const products = createCatalog();

    // act
    renderStore({ products });

    // assert
    const typeFilter = await screen.findByRole("radiogroup", {
      name: "Filter by Type",
    });
    const goalFilter = screen.getByRole("radiogroup", {
      name: "Filter by Goal",
    });

    expect(
      within(typeFilter)
        .getAllByRole("radio")
        .map((chip) => chip.textContent),
    ).toEqual(["All", "Workouts", "Nutrition Plans", "E-Books"]);
    expect(
      within(goalFilter)
        .getAllByRole("radio")
        .map((chip) => chip.textContent),
    ).toEqual(["All", "Muscle Building", "Fat Loss", "Wellness"]);
    expect(
      within(typeFilter).getByRole("radio", { name: "All" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("hides a dimension whose published resources share a single value", async () => {
    // arrange
    const products = [
      createProduct(),
      {
        ...createProduct(),
        goals: [GOAL_FAT_LOSS],
        slug: "lean-kitchen",
        title: "Lean Kitchen",
      },
    ];

    // act
    renderStore({ products });

    // assert
    expect(
      await screen.findByRole("radiogroup", { name: "Filter by Goal" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("radiogroup", { name: "Filter by Type" }),
    ).not.toBeInTheDocument();
  });

  it("filters the catalog and records the choice in the URL", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({ products: createCatalog() });

    // act
    await user.click(await screen.findByRole("radio", { name: "E-Books" }));

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Hormone Harmony" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Glute Growth Guide" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).not.toBeInTheDocument();
    expect(router.state.location.search).toBe("?type=e-books");
    expect(screen.getByRole("radio", { name: "E-Books" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("requires both dimensions once a Type and a Goal are chosen", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({ products: createCatalog() });

    // act
    await user.click(await screen.findByRole("radio", { name: "Workouts" }));
    await user.click(screen.getByRole("radio", { name: "Wellness" }));

    // assert
    expect(
      screen.getByRole("heading", { level: 3, name: "Glute Growth Guide" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(router.state.location.search).toBe("?type=workouts&goal=wellness");
  });

  it("removes a dimension from the URL when All is chosen again", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({
      products: createCatalog(),
      url: "/store?type=workouts",
    });
    const typeFilter = await screen.findByRole("radiogroup", {
      name: "Filter by Type",
    });

    // act
    await user.click(within(typeFilter).getByRole("radio", { name: "All" }));

    // assert
    expect(router.state.location.search).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("restores the previous selection when the browser goes back", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({ products: createCatalog() });

    await user.click(await screen.findByRole("radio", { name: "E-Books" }));
    await user.click(screen.getByRole("radio", { name: "Workouts" }));

    // act
    await act(async () => {
      await router.navigate(-1);
    });

    // assert
    expect(router.state.location.search).toBe("?type=e-books");
    expect(screen.getByRole("radio", { name: "E-Books" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("renders a directly opened filtered URL already filtered", async () => {
    // arrange
    const products = createCatalog();

    // act
    renderStore({ products, url: "/store?goal=fat-loss" });

    // assert
    expect(
      await screen.findByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "Fat Loss" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("offers a way out when a valid combination matches nothing", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({
      products: createCatalog(),
      url: "/store?type=nutrition-plans&goal=wellness",
    });

    // act
    expect(
      await screen.findByText("No products found matching your filters."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    // assert
    expect(router.state.location.search).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(
      screen.queryByText("No products found matching your filters."),
    ).not.toBeInTheDocument();
  });

  it("announces how many resources the filters matched", async () => {
    // arrange
    const user = userEvent.setup();

    renderStore({ products: createCatalog() });

    // act
    await user.click(await screen.findByRole("radio", { name: "E-Books" }));

    // assert
    expect(screen.getByRole("status")).toHaveTextContent(
      "2 products match your filters.",
    );

    await user.click(screen.getByRole("radio", { name: "Muscle Building" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "1 product matches your filters.",
    );
  });

  it("announces an empty result", async () => {
    // arrange
    const products = createCatalog();

    // act
    renderStore({ products, url: "/store?type=nutrition-plans&goal=wellness" });

    // assert
    expect(await screen.findByRole("status")).toHaveTextContent(
      "No products match your filters.",
    );
  });

  it("moves across the radios and activates from the keyboard", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({ products: createCatalog() });
    const typeFilter = await screen.findByRole("radiogroup", {
      name: "Filter by Type",
    });

    // act
    within(typeFilter).getByRole("radio", { name: "All" }).focus();
    await user.keyboard("{ArrowRight}");
    const focusedChip = within(typeFilter).getByRole("radio", {
      name: "Workouts",
    });
    await user.keyboard("{Enter}");

    // assert
    expect(focusedChip).toHaveFocus();
    expect(router.state.location.search).toBe("?type=workouts");
    expect(
      within(typeFilter).getByRole("radio", { name: "Workouts" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("keeps the first choice when a second lands in the same render", async () => {
    // arrange
    const { router } = renderStore({ products: createCatalog() });

    await screen.findByRole("radio", { name: "E-Books" });

    // act
    // `fireEvent` rather than `userEvent`: the point is two choices reaching
    // React in one batch, which awaited interactions never produce.
    act(() => {
      fireEvent.click(screen.getByRole("radio", { name: "E-Books" }));
      fireEvent.click(screen.getByRole("radio", { name: "Wellness" }));
    });

    // assert
    expect(router.state.location.search).toBe("?type=e-books&goal=wellness");
  });

  it("takes the same choice again after a navigation was interrupted", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({ products: createCatalog() });

    await screen.findByRole("radio", { name: "E-Books" });

    // act
    // The interruption settles on the search the choice started from, so the
    // URL never registers that anything happened.
    await act(async () => {
      fireEvent.click(screen.getByRole("radio", { name: "E-Books" }));
      await router.navigate("/store");
    });
    expect(router.state.location.search).toBe("");

    await user.click(screen.getByRole("radio", { name: "E-Books" }));

    // assert
    expect(router.state.location.search).toBe("?type=e-books");
  });

  it("leaves the filters alone when a chip only takes focus again", async () => {
    // arrange
    const user = userEvent.setup();
    const { router } = renderStore({
      products: createCatalog(),
      url: "/store?type=nutrition-plans&goal=wellness",
    });

    await user.click(
      await screen.findByRole("button", { name: "Clear filters" }),
    );

    // act
    screen.getByRole("radio", { name: "Nutrition Plans" }).focus();
    await user.tab();
    await user.tab({ shift: true });

    // assert
    expect(router.state.location.search).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(
      screen.getByRole("radio", { name: "Nutrition Plans" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("has no obvious accessibility violations while nothing matches", async () => {
    // arrange
    const products = createCatalog();

    // act
    const { baseElement } = renderStore({
      products,
      url: "/store?type=nutrition-plans&goal=wellness",
    });
    await screen.findByRole("button", { name: "Clear filters" });
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it("has no obvious accessibility violations with the filters on show", async () => {
    // arrange
    const user = userEvent.setup();
    const { baseElement } = renderStore({ products: createCatalog() });

    // act
    await user.click(await screen.findByRole("radio", { name: "E-Books" }));
    const results = await axe(baseElement);

    // assert
    expect(results.violations).toEqual([]);
  });

  it('keeps a taxonomy value slugged "all" apart from the All chip', async () => {
    // arrange
    const products = [
      { ...createProduct(), types: [TYPE_ALL_LEVELS] },
      {
        ...createProduct(),
        slug: "lean-kitchen",
        title: "Lean Kitchen",
        types: [TYPE_WORKOUTS],
      },
    ];

    // act
    const { router } = renderStore({ products });
    const typeFilter = await screen.findByRole("radiogroup", {
      name: "Filter by Type",
    });

    // assert
    expect(
      within(typeFilter).getByRole("radio", { name: "All" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      within(typeFilter).getByRole("radio", { name: "All Levels" }),
    ).toHaveAttribute("aria-checked", "false");

    await userEvent
      .setup()
      .click(within(typeFilter).getByRole("radio", { name: "All Levels" }));

    expect(router.state.location.search).toBe("?type=all");
    expect(
      within(typeFilter).getByRole("radio", { name: "All Levels" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  it("keeps a filtered-out resource in the cart", async () => {
    // arrange
    localStorage.setItem(
      STORE_CART_STORAGE_KEY,
      JSON.stringify({ productSlugs: ["lean-kitchen"], version: 1 }),
    );

    // act
    renderStore({ products: createCatalog(), url: "/store?type=workouts" });

    // assert
    expect(
      await screen.findByRole("button", { name: "Cart, 1 item" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Lean Kitchen" }),
    ).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORE_CART_STORAGE_KEY)!)).toEqual({
      productSlugs: ["lean-kitchen"],
      version: 1,
    });
  });

  it("drops the Free resources section while nothing matches", async () => {
    // arrange
    const products = createCatalog();

    // act
    renderStore({ products, url: "/store?type=nutrition-plans&goal=wellness" });

    // assert
    expect(
      await screen.findByText("No products found matching your filters."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Free resources" }),
    ).not.toBeInTheDocument();
    expect(screen.queryAllByRole("article")).toEqual([]);
  });

  it("holds on to focus when clearing the filters removes the button", async () => {
    // arrange
    const user = userEvent.setup();

    renderStore({
      products: createCatalog(),
      url: "/store?type=nutrition-plans&goal=wellness",
    });

    // act
    await user.click(
      await screen.findByRole("button", { name: "Clear filters" }),
    );

    // assert
    expect(
      screen.getByRole("radio", { name: "Nutrition Plans" }),
    ).toHaveFocus();
    expect(document.body).not.toHaveFocus();
  });
});

describe("free-only store", () => {
  it("renders the free-only store without plans or a currency choice", async () => {
    // arrange
    const products = [createProduct()];

    // act
    renderStore({ paidProductsOffered: false, products });

    // assert
    expect(
      await screen.findByRole("heading", { level: 1, name: "Free resources" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Free workout and nutrition guides to get you started."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "Currency" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Plans" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Free resources" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Get Hormone Harmony for free" }),
    ).toBeInTheDocument();
  });

  it("shows the getting-ready state under the free-only heading when no free product is published", async () => {
    // arrange
    const products: readonly StoreProduct[] = [];

    // act
    renderStore({ paidProductsOffered: false, products });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 2,
        name: "The store is getting ready",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Free resources" }),
    ).toBeInTheDocument();
  });

  it("keeps today's store when paid products are offered", async () => {
    // arrange
    const products = [createProduct(), createPlan()];

    // act
    renderStore({ paidProductsOffered: true, products });

    // assert
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Find the right plan",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Currency" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Plans" })).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Free resources" }),
    ).toBeInTheDocument();
  });
});

describe("returning from a cancelled payment", () => {
  it("opens her saved cart with the payment notice and drops the return marker from the address", async () => {
    // arrange
    seedCancelledCheckout();

    // act
    const { router } = renderStore({
      products: [createPlan(), createProduct()],
      url: "/store?payment=cancelled",
    });

    // assert
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(await within(dialog).findByRole("status")).toHaveTextContent(
      "Payment not completed. Your cart is saved.",
    );
    expect(
      within(dialog).getByText("30-Day Fat Loss Plan"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.search).toBe("");
    });
  });

  it("brings back her email and ticked boxes on the details step", async () => {
    // arrange
    const user = userEvent.setup();
    seedCancelledCheckout();
    renderStore({
      products: [createPlan(), createProduct()],
      url: "/store?payment=cancelled",
    });
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });

    // act
    await user.click(
      await within(dialog).findByRole("button", { name: "Continue" }),
    );

    // assert
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
    expect(
      within(dialog).getByRole("textbox", { name: /^Email address/ }),
    ).toHaveValue("woman@example.com");
    expect(
      within(dialog).getByRole("checkbox", { name: /^I agree to the Terms/ }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("checkbox", { name: /^Start my download now/ }),
    ).toBeChecked();
    expect(
      within(dialog).getByRole("button", { name: "Continue to payment" }),
    ).not.toHaveAttribute("aria-disabled");
  });

  it("lets her dismiss the payment notice", async () => {
    // arrange
    const user = userEvent.setup();
    seedCancelledCheckout();
    renderStore({
      products: [createPlan(), createProduct()],
      url: "/store?payment=cancelled",
    });
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    await within(dialog).findByRole("status");

    // act
    await user.click(within(dialog).getByRole("button", { name: "Dismiss" }));

    // assert
    expect(within(dialog).queryByRole("status")).not.toBeInTheDocument();
  });
});

function seedCancelledCheckout() {
  localStorage.setItem(
    STORE_CART_STORAGE_KEY,
    JSON.stringify({ productSlugs: ["fat-loss-plan"], version: 1 }),
  );
  sessionStorage.setItem(
    STORE_CHECKOUT_DETAILS_STORAGE_KEY,
    JSON.stringify({
      deliveryConsent: true,
      email: "woman@example.com",
      marketingConsent: false,
      termsAccepted: true,
    }),
  );
  server.use(
    http.get(storeCatalogApiUrl(), () =>
      HttpResponse.json({
        products: [createPlan(), createProduct()],
        paidProductsOffered: true,
        success: true,
      }),
    ),
  );
}

async function chooseCurrency(
  user: ReturnType<typeof userEvent.setup>,
  option: string,
) {
  await user.click(await screen.findByRole("combobox", { name: "Currency" }));
  await user.click(screen.getByRole("option", { name: option }));
}

function mockBrowserTimeZone(timeZone: string) {
  const resolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;

  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...resolvedOptions.call(this), timeZone };
    },
  );
}

function renderStore(options: {
  catalog?: { products: readonly StoreProduct[] };
  paidProductsOffered?: boolean;
  catalogError?: Response;
  savedCurrency?: StoreCurrency | null;
  products?: readonly StoreProduct[];
  url?: string;
}) {
  const loadCatalog = () => {
    if (options.catalogError) {
      throw options.catalogError;
    }

    return {
      paidProductsOffered: options.paidProductsOffered ?? true,
      products: options.catalog?.products ?? options.products ?? [],
    };
  };
  const router = createMemoryRouter(
    [
      {
        Component: () => (
          <StoreCartProvider
            savedCurrency={
              options.savedCurrency === undefined
                ? "EUR"
                : options.savedCurrency
            }
          >
            <StoreCartButton />
            {/* The public layout renders every route inside this landmark, so
                the harness does too and axe judges the real page structure. */}
            <main aria-label="Public site content">
              <CatalogRoute />
            </main>
            <StoreCartDrawer
              botDetection={{ provider: "static", token: "static-store-token" }}
            />
          </StoreCartProvider>
        ),
        ErrorBoundary: CatalogErrorBoundary,
        loader: loadCatalog,
        path: "/store",
        shouldRevalidate,
      },
      {
        loader: () => fetch(storeCatalogApiUrl()),
        path: storeCatalogApiUrl(),
      },
    ],
    { initialEntries: [options.url ?? "/store"] },
  );

  return {
    ...render(<RouterProvider router={router} />),
    router,
  };
}

const TYPE_WORKOUTS = { displayOrder: 1, label: "Workouts", slug: "workouts" };
const TYPE_NUTRITION_PLANS = {
  displayOrder: 2,
  label: "Nutrition Plans",
  slug: "nutrition-plans",
};
const TYPE_E_BOOKS = { displayOrder: 3, label: "E-Books", slug: "e-books" };
const TYPE_ALL_LEVELS = {
  displayOrder: 4,
  label: "All Levels",
  slug: "all",
};
const GOAL_MUSCLE_BUILDING = {
  displayOrder: 1,
  label: "Muscle Building",
  slug: "muscle-building",
};
const GOAL_FAT_LOSS = { displayOrder: 2, label: "Fat Loss", slug: "fat-loss" };
const GOAL_WELLNESS = { displayOrder: 3, label: "Wellness", slug: "wellness" };

function createCatalog() {
  return [
    createProduct(),
    {
      ...createProduct(),
      goals: [GOAL_FAT_LOSS],
      slug: "lean-kitchen",
      title: "Lean Kitchen",
      types: [TYPE_NUTRITION_PLANS],
    },
    {
      ...createProduct(),
      goals: [GOAL_MUSCLE_BUILDING, GOAL_WELLNESS],
      slug: "glute-growth-guide",
      title: "Glute Growth Guide",
      types: [TYPE_WORKOUTS, TYPE_E_BOOKS],
    },
  ];
}

function createPlan(): StoreProduct {
  return {
    ...createProduct(),
    cover: {
      alt: "30-Day Fat Loss Plan cover",
      url: "/api/store/covers/fat-loss-plan.webp",
    },
    goals: [GOAL_FAT_LOSS],
    price: { ronCents: 19900, eurCents: 3900, usdCents: 4500 },
    slug: "fat-loss-plan",
    title: "30-Day Fat Loss Plan",
    types: [TYPE_WORKOUTS],
  };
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
    goals: [GOAL_WELLNESS],
    includedItems: ["Phase-by-phase guidance"],
    price: null,
    slug: "hormone-harmony",
    title: "Hormone Harmony",
    types: [TYPE_E_BOOKS],
  };
}
