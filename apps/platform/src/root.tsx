import { ClerkProvider } from "@clerk/react-router";
import { appBasePathDocumentAttribute, appUrl } from "~/shared/http/base-path";
import { isComingSoonMarker } from "~/shared/http/coming-soon-marker";
import dmSansLatinFontUrl from "@fontsource-variable/dm-sans/files/dm-sans-latin-opsz-normal.woff2?url";
import playfairDisplayLatinFontUrl from "@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2?url";
import { Toaster } from "~/shared/design-system/toast";
import { MotionConfig } from "motion/react";
import "~/app.css";
import { useLayoutEffect, type PropsWithChildren } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLoaderData,
  useLocation,
  useMatches,
  useRouteError,
  type LinksFunction,
  type MetaFunction,
} from "react-router";

import {
  CLIENT_PORTAL_ROUTE_SEGMENT,
  isPortalRouteHandle,
  portalForPathname,
  type PortalRouteSegment,
} from "~/bounded-contexts/access/public/paths";
import {
  AccessDeniedPage,
  resolveAccessDeniedRecovery,
} from "~/bounded-contexts/access/accounts/ui/shared/access-denied-page";
import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import { isRecordablePath } from "~/shared/visitor-analytics/recordable-pages";
import { isRecorderInDocument } from "~/shared/visitor-analytics/recorder-script";

import { ComingSoonPage, RootErrorPage } from "./root-error-page";
import type { loader } from "./root.server";

export { loader, middleware } from "./root.server";

// React Router hands the errored route's own `meta` the error, which is the
// only place a 404 can name itself before `<Meta />` renders. Without the
// error arms the document keeps the app's default title, and an unmatched URL
// reads as the home page in history, bookmarks and search results.
//
// The 403 arm exists for the same reason at the other end: a portal denial is
// rendered by this route's boundary, so without it a page telling a person
// they have no access would sit in their history under the app's own name.
export const meta: MetaFunction = ({ error }) => {
  if (isComingSoonPlaceholder(error)) {
    return [
      { title: "Evoa — Coming soon" },
      { name: "robots", content: "noindex" },
    ];
  }

  if (isRouteErrorResponse(error) && error.status === 404) {
    return [
      { title: "Page Not Found | Evoa" },
      {
        name: "description",
        content: "This page does not exist. Head back to the home page.",
      },
    ];
  }

  if (isRouteErrorResponse(error) && error.status === 403) {
    return [
      { title: "Access denied | Evoa" },
      {
        name: "description",
        content:
          "This page is not available to your account. Head back to a page you can reach.",
      },
    ];
  }

  if (error) {
    return [
      { title: "Something Went Wrong | Evoa" },
      {
        name: "description",
        content: "This page could not be loaded. Please try again.",
      },
    ];
  }

  return [
    { title: "Evoa" },
    {
      name: "description",
      content:
        "Coaching for women who want training, nutrition support, and a plan that fits real life.",
    },
  ];
};

export const links: LinksFunction = () => [
  {
    rel: "icon",
    href: appUrl("icon.svg"),
    type: "image/svg+xml",
  },
  ...[dmSansLatinFontUrl, playfairDisplayLatinFontUrl].map((fontUrl) => ({
    rel: "preload",
    href: appUrl(fontUrl),
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous" as const,
  })),
];

// React Router renders `ErrorBoundary` *instead of* the default export, so the
// document shell has to live in `Layout` — the one component that wraps both.
// While it sat on `Root`, an unmatched URL lost `<head>`, the stylesheet and
// the title along with the route tree, which is what rendered the old bare
// "Unhandled Thrown Response!" page.
export function Layout({ children }: PropsWithChildren) {
  const { pathname } = useLocation();
  const shellPortal = useRenderedShellPortal();
  const pathPortal = portalForPathname(pathname);
  // The placeholder is a static page: it names no bundle and no route manifest.
  const isPlaceholder = isComingSoonPlaceholder(useRouteError());
  const isRecordingWhereItMustNot =
    useReloadWhenRecordingOutsideRecordablePages(pathname);
  return (
    <html
      className="relative"
      data-portal={shellPortal}
      lang="en"
      {...appBasePathDocumentAttribute()}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content={viewportContentFor(pathPortal)} />
        <Meta />
        <Links />
      </head>
      <body>
        <MotionConfig reducedMotion="user">
          {isRecordingWhereItMustNot ? null : children}
        </MotionConfig>
        {isPlaceholder ? null : (
          <>
            <Toaster />
            <ScrollRestoration />
            <Scripts />
          </>
        )}
      </body>
    </html>
  );
}

export default function Root() {
  const loaderData = useLoaderData<typeof loader>();
  return (
    <ClerkProvider loaderData={loaderData}>
      <Outlet />
    </ClerkProvider>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();

  if (isComingSoonPlaceholder(error)) {
    return <ComingSoonPage />;
  }

  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <RootErrorPage
        description="The page you asked for doesn't exist, or it has moved somewhere else."
        heading="Page not found"
        statusLabel="Error 404"
      />
    );
  }

  // A portal guard is route middleware, and React Router bubbles a middleware
  // error past every route that was going to load data — the root's own loader
  // included — so this boundary is where a portal denial lands no matter which
  // portal threw it. The recovery destination travels in the response body the
  // guard wrote.
  if (isRouteErrorResponse(error) && error.status === 403) {
    return (
      <AccessDeniedPage
        continuePath={STORE_PATH}
        recovery={resolveAccessDeniedRecovery(error.data)}
      />
    );
  }

  return (
    <RootErrorPage
      description="Something went wrong at our end. Try again in a moment, or head back to the home page."
      heading="Something went wrong"
      statusLabel={resolveErrorStatusLabel(error)}
    />
  );
}

// The public shell loads such a page as a document before it renders. A page
// that gets here in a recorded document all the same is held back, so nothing
// of it reaches the recording, until the reload has unloaded the recorder.
function useReloadWhenRecordingOutsideRecordablePages(
  pathname: string,
): boolean {
  const isRecordingWhereItMustNot =
    typeof document !== "undefined" &&
    isRecorderInDocument() &&
    !isRecordablePath(pathname);

  useLayoutEffect(() => {
    if (isRecordingWhereItMustNot) {
      window.location.reload();
    }
  }, [isRecordingWhereItMustNot, pathname]);

  return isRecordingWhereItMustNot;
}

function isComingSoonPlaceholder(error: unknown): boolean {
  return isRouteErrorResponse(error) && isComingSoonMarker(error.data);
}

function useRenderedShellPortal() {
  const matches = useMatches();
  const rootBoundaryError = useRouteError();

  if (rootBoundaryError !== null) {
    return undefined;
  }

  return matches.map(({ handle }) => handle).find(isPortalRouteHandle)?.portal;
}

function viewportContentFor(portal: PortalRouteSegment | undefined) {
  if (portal === CLIENT_PORTAL_ROUTE_SEGMENT) {
    return "width=device-width, initial-scale=1, viewport-fit=cover";
  }

  return "width=device-width, initial-scale=1";
}

function resolveErrorStatusLabel(error: unknown) {
  return isRouteErrorResponse(error)
    ? `Error ${error.status}`
    : "Unexpected error";
}
