import type { RouteConfigEntry } from "@react-router/dev/routes";
import { matchPath } from "react-router";
import { describe, expect, it } from "vitest";

import {
  CLIENT_PORTAL_PATH,
  COACH_PORTAL_PATH,
  INVITATION_PATH,
  SIGN_IN_FAILED_PATH,
  SIGN_IN_ROUTE_SEGMENT,
} from "~/bounded-contexts/access/public/paths";
import { CLIENT_WELCOME_PATH } from "~/bounded-contexts/clients/clients/public/paths";
import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import {
  STORE_CHECKOUT_COMPLETE_PATH,
  STORE_DOWNLOAD_PATH,
  storeProductPath,
} from "~/bounded-contexts/sales/store/public/paths";
import {
  CHECKOUT_COMPLETE_PATH,
  SELECT_BUNDLE_ROUTE_SEGMENT,
} from "~/bounded-contexts/sales/subscriptions/public/paths";
import {
  COACH_PROMO_SIGNUPS_PATH,
  WAITLIST_API_PATH,
  WAITLIST_CONFIRMATION_ROUTE_SEGMENT,
} from "~/bounded-contexts/sales/waitlist/public/paths";
import { BOOK_PATH } from "~/bounded-contexts/scheduling/assessment-calls/public/paths";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import { PRICING_PATH } from "~/surfaces/public-site/paths";
import { publicSiteRoutes } from "~/surfaces/public-site/routes";

const RECORDABLE_PATHS = [
  "/",
  PRICING_PATH,
  "/blog",
  "/blog/any-article",
  "/privacy",
  "/terms",
  BOOK_PATH,
  STORE_PATH,
  storeProductPath("some-ebook"),
  "/pricing/",
];

const NOT_RECORDABLE_PATHS = [
  STORE_DOWNLOAD_PATH,
  STORE_CHECKOUT_COMPLETE_PATH,
  CHECKOUT_COMPLETE_PATH,
  `/${SELECT_BUNDLE_ROUTE_SEGMENT}`,
  `/${SIGN_IN_ROUTE_SEGMENT}`,
  SIGN_IN_FAILED_PATH,
  INVITATION_PATH,
  `/${WAITLIST_CONFIRMATION_ROUTE_SEGMENT}`,
  `${BOOK_PATH}/abc/join`,
  CLIENT_PORTAL_PATH,
  CLIENT_WELCOME_PATH,
  COACH_PORTAL_PATH,
  COACH_PROMO_SIGNUPS_PATH,
  WAITLIST_API_PATH,
  "/store/a/b",
  "/unknown",
];

const OTHER_SPELLINGS_OF_THE_DOWNLOAD_PAGE = [
  `${STORE_DOWNLOAD_PATH}/`,
  "/store/Download",
  "/store/%64ownload",
];

describe("recordable pages", () => {
  it.each(RECORDABLE_PATHS)("includes %s", (path) => {
    expect(isRecordablePath(path)).toBe(true);
  });

  it.each([...NOT_RECORDABLE_PATHS, ...OTHER_SPELLINGS_OF_THE_DOWNLOAD_PAGE])(
    "excludes %s",
    (path) => {
      expect(isRecordablePath(path)).toBe(false);
    },
  );

  it("has a decision for every public-site route", () => {
    // arrange
    const decidedPaths = [...RECORDABLE_PATHS, ...NOT_RECORDABLE_PATHS];

    // act
    const routePaths = pagePathsOf(publicSiteRoutes);
    const undecidedPaths = routePaths.filter(
      (routePath) => !decidedPaths.some((path) => matchPath(routePath, path)),
    );

    // assert
    expect(routePaths).toContain(PRICING_PATH);
    expect(undecidedPaths).toEqual([]);
  });
});

function pagePathsOf(routes: RouteConfigEntry[], parentPath = ""): string[] {
  return routes.flatMap((route) => {
    const path = route.path ? `${parentPath}/${route.path}` : parentPath;

    return route.children ? pagePathsOf(route.children, path) : [path || "/"];
  });
}
