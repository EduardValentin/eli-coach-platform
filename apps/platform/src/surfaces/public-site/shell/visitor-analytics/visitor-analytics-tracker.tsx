import { useEffect, useEffectEvent, useRef } from "react";
import { useLocation } from "react-router";

import type { VisitorAnalyticsConfig } from "~/shared/visitor-analytics/visitor-analytics";

import { buildExternalReferrer, buildPageAddress } from "./page-view";

type UmamiPageView = {
  referrer: string;
  title: string;
  url: string;
};

type UmamiTracker = {
  track: (
    buildPageView: (props: UmamiPageView) => UmamiPageView,
  ) => Promise<unknown>;
};

type PageView = {
  address: string;
  pathname: string;
  referrer: string;
  title: string;
};

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

// document.referrer outlives the public shell, which unmounts in the portals.
let isArrivalSent = false;

export function VisitorAnalyticsTracker({
  config,
}: {
  config: NonNullable<VisitorAnalyticsConfig>;
}) {
  useSendPageViews(config.scriptSrc);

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
  } catch {
    // A lost page view must never reach the visitor or the error log.
  }
}
