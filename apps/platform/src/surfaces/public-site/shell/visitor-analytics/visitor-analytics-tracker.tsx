import { useEffect, useEffectEvent, useRef } from "react";
import { useLocation } from "react-router";

import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";
import {
  closeVisitorPage,
  flushVisitorEvents,
  openVisitorPage,
  type UmamiTracker,
} from "~/shared/visitor-analytics/visitor-events";

import { buildExternalReferrer, buildPageAddress } from "./page-view";
import { notePageViewSent } from "./recorder-loader";
import { useStayCheckpoints } from "./stay-checkpoints";

type PageView = {
  address: string;
  pathname: string;
  referrer: string;
  title: string;
};

// document.referrer outlives the public shell, which unmounts in the portals.
let isArrivalSent = false;

export function VisitorAnalyticsTracker({
  config,
}: {
  config: NonNullable<VisitorAnalyticsConfig>;
}) {
  const { pathname } = useLocation();

  useSendPageViews(config.scriptSrc);
  useStayCheckpoints(pathname);

  return (
    <script
      async
      data-auto-track="false"
      data-website-id={config.websiteId}
      src={config.scriptSrc}
    />
  );
}

function useSendPageViews(scriptSrc: string) {
  const { pathname, search } = useLocation();
  const latestPageView = useRef<PageView | null>(null);
  const pendingPageViews = useRef<PageView[]>([]);

  const notePageView = useEffectEvent(() => {
    const previous = latestPageView.current;

    if (previous?.pathname === pathname) {
      // StrictMode closes the page and mounts again with the same page view.
      openVisitorPage(previous.address);
      return;
    }

    const pageView = {
      address: buildPageAddress({ pathname, search }),
      pathname,
      referrer: previous?.pathname ?? readUnsentExternalReferrer(),
      title: document.title,
    };

    latestPageView.current = pageView;
    pendingPageViews.current.push(pageView);
    openVisitorPage(pageView.address);
  });

  useEffect(() => {
    const sendPendingPageViews = () => {
      if (window.umami === undefined) {
        return;
      }

      for (const pageView of pendingPageViews.current.splice(0)) {
        isArrivalSent = true;
        void sendPageView(window.umami, pageView);
      }

      flushVisitorEvents();
    };

    notePageView();
    sendPendingPageViews();

    if (pendingPageViews.current.length === 0) {
      return;
    }

    const script = findScript(scriptSrc);
    script?.addEventListener("load", sendPendingPageViews);

    return () => script?.removeEventListener("load", sendPendingPageViews);
  }, [pathname, scriptSrc]);

  useEffect(() => closeVisitorPage, []);
}

function readUnsentExternalReferrer(): string {
  return isArrivalSent
    ? ""
    : buildExternalReferrer({
        origin: window.location.origin,
        referrer: document.referrer,
      });
}

function findScript(src: string): HTMLScriptElement | undefined {
  return Array.from(document.scripts).find(
    (script) => script.getAttribute("src") === src,
  );
}

async function sendPageView(umami: UmamiTracker, pageView: PageView) {
  try {
    await umami.track((props) => ({
      ...props,
      referrer: pageView.referrer,
      title: pageView.title,
      url: pageView.address,
    }));
    notePageViewSent();
  } catch {
    // A lost page view must never reach the visitor or the error log.
  }
}
