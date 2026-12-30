import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { useIntervalWhileVisible } from "~/shared/design-system/lib";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useLocation,
  useMatches,
} from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";
import { AdSourceProvider } from "~/shared/visitor-analytics/ad-source";

import { PublicFooterCta } from "~/surfaces/public-site/sections/footer-cta/footer-cta";
import {
  StoreCartButton,
  StoreCartDrawer,
} from "~/bounded-contexts/sales/store/ui/public/cart/cart-drawer";
import { StoreCartProvider } from "~/bounded-contexts/sales/store/ui/public/cart/cart-provider";

import { useWaitlistReadFetcher } from "~/bounded-contexts/sales/waitlist/ui/public/api-client";

import { PublicLayout, type PublicContentFrame } from "./public-layout";
import { loader, middleware } from "./layout.server";
import { RecordingNotice } from "./recording-notice/recording-notice";
import { RecordingPreferencesProvider } from "./recording-notice/recording-preferences";
import { LandingSectionWatcher } from "./visitor-analytics/landing-section-watcher";
import { RecordingBoundary } from "./visitor-analytics/recording-boundary";
import { VisitorAnalyticsTracker } from "./visitor-analytics/visitor-analytics-tracker";

export { loader, middleware };

const WAITLIST_REREAD_INTERVAL_MS = 30_000;

type PublicPage = "landing" | "other";

type RereadArrival = {
  requestedUnder: WaitlistPresentation;
  waitlist: WaitlistPresentation;
};

// Shared page settings that no query parameter changes: a filter click must not
// re-fetch the shell, or the URL would wait on it. A submission is declined too,
// because a submission must not change what the page shows (PRD Rule 19): a new
// and a repeated signup leave the same page. Anything else re-fetches the shell.
export function shouldRevalidate({
  currentUrl,
  defaultShouldRevalidate,
  formMethod,
  nextUrl,
}: ShouldRevalidateFunctionArgs) {
  if (formMethod) {
    return false;
  }

  const changesOnlyTheQuery =
    currentUrl.href !== nextUrl.href &&
    currentUrl.pathname === nextUrl.pathname;

  return changesOnlyTheQuery ? false : defaultShouldRevalidate;
}

export type PublicOutletContext = {
  botDetection: BotDetectionConfig;
  waitlist: WaitlistPresentation;
};

export default function PublicLayoutRoute() {
  const {
    botDetection,
    session,
    savedStoreCurrency,
    storePath,
    visitorAnalytics,
    waitlist: shellWaitlist,
  } = useLoaderData<typeof loader>();
  const location = useLocation();
  const contentFrame = useContentFrame();
  const page: PublicPage = location.pathname === "/" ? "landing" : "other";
  const scrollBehavior = page === "landing" ? "hero-overlay" : "solid";
  const waitlist = useLandingWaitlistReread(shellWaitlist, page);

  const homepageFooterCta =
    page === "landing" ? (
      <PublicFooterCta botDetection={botDetection} waitlist={waitlist} />
    ) : undefined;

  const publicSite = (
    <AdSourceProvider>
      <PublicLayout
        contentFrame={contentFrame}
        homepageFooterCta={homepageFooterCta}
        navigationActions={<StoreCartButton />}
        scrollBehavior={scrollBehavior}
        session={session}
        storePath={storePath}
        waitlist={waitlist}
      >
        <Outlet
          context={{ botDetection, waitlist } satisfies PublicOutletContext}
        />
      </PublicLayout>
    </AdSourceProvider>
  );

  return (
    <StoreCartProvider savedCurrency={savedStoreCurrency}>
      {visitorAnalytics ? (
        <RecordingPreferencesProvider>
          {publicSite}
          <RecordingNotice config={visitorAnalytics} />
        </RecordingPreferencesProvider>
      ) : (
        publicSite
      )}
      <StoreCartDrawer botDetection={botDetection} />
      {/* The watcher comes first: on leaving the public site it reports the
          last section before the tracker closes the page. */}
      {visitorAnalytics && page === "landing" && <LandingSectionWatcher />}
      {visitorAnalytics && (
        <>
          <VisitorAnalyticsTracker config={visitorAnalytics} />
          <RecordingBoundary config={visitorAnalytics} />
        </>
      )}
    </StoreCartProvider>
  );
}

function useLandingWaitlistReread(
  shellWaitlist: WaitlistPresentation,
  page: PublicPage,
): WaitlistPresentation {
  const { read, waitlist: reread } = useWaitlistReadFetcher();
  const shellReadAtRequest = useRef(shellWaitlist);
  const [arrival, setArrival] = useState<RereadArrival | null>(null);
  const requestReread = () => {
    shellReadAtRequest.current = shellWaitlist;
    read();
  };
  const noteArrival = useEffectEvent((waitlist: WaitlistPresentation) => {
    setArrival({ requestedUnder: shellReadAtRequest.current, waitlist });
  });

  useEffect(() => {
    if (reread !== null) {
      noteArrival(reread);
    }
  }, [reread]);

  // The router keeps the shell loader's waitlist object until that loader runs
  // again, so a re-read requested under another object is older than what the
  // shell read and is not shown.
  const shown =
    page === "landing" && arrival?.requestedUnder === shellWaitlist
      ? arrival.waitlist
      : shellWaitlist;
  const rereads = page === "landing" && shown.mode !== "disabled";

  useIntervalWhileVisible(
    requestReread,
    rereads ? WAITLIST_REREAD_INTERVAL_MS : null,
  );

  return shown;
}

function useContentFrame(): PublicContentFrame {
  const matches = useMatches();
  const opensFullBleed = matches.some(
    ({ handle }) =>
      typeof handle === "object" &&
      handle !== null &&
      "publicContentFrame" in handle &&
      handle.publicContentFrame === "full-bleed",
  );

  return opensFullBleed ? "full-bleed" : "padded";
}
