import { describe, expect, it } from "vitest";
import type { RouteConfigEntry } from "@react-router/dev/routes";
import appRoutes from "~/routes";
import { salesRoutes } from "./routes";
import { disabledPaymentResponse } from "./disabled-payment-routes.server";

// Adding a sales route requires an explicit decision about its availability before paid launch.
const openRoutes = [
  "api/waitlist",
  "api/waitlist/confirmation/resolution",
  "api/waitlist/confirmation",
  "api/store/catalog",
  "api/store/acquisitions",
  "api/store/checkouts",
  "api/store/downloads",
  "api/store/downloads/contents",
  "api/store/covers/:assetKey",
  "api/store/orders/email",
  "api/management/store/product-validations",
  "api/management/store/products",
  "api/management/store/products/:productId",
  "api/management/store/products/:productId/versions",
  "api/management/store/products/:productId/prices",
  "store",
  "store/download",
  "store/:slug",
  "client/ended",
];

function mountedRoutes(
  entries: readonly RouteConfigEntry[],
  parent = "",
): { file: string; path: string }[] {
  return entries.flatMap((entry) => {
    const path = [parent, entry.path].filter(Boolean).join("/");
    return [
      { file: entry.file, path },
      ...mountedRoutes(entry.children ?? [], path),
    ];
  });
}

describe("sales routes with payments disabled", () => {
  it("opens only the reviewed non-billing routes", () => {
    // arrange
    const salesFiles = new Set(
      Object.values(salesRoutes)
        .flat()
        .map((route) => route.file),
    );
    const routes = mountedRoutes(appRoutes).filter((route) =>
      salesFiles.has(route.file),
    );
    expect(new Set(routes.map((route) => route.file))).toEqual(salesFiles);

    // act
    const open = routes.filter(({ path }) => {
      if (!path) throw new Error("Expected a named sales route");
      try {
        return disabledPaymentResponse(path) === undefined;
      } catch (error) {
        if (error instanceof Response && error.status === 404) return false;
        throw error;
      }
    });

    // assert
    expect(open.map(({ path }) => path).sort()).toEqual([...openRoutes].sort());
  });
});
