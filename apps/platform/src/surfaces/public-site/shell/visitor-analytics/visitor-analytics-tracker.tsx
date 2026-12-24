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
};

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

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
  const pendingPageView = useRef<PageView | null>(null);

  const notePageView = useEffectEvent(() => {
    const previous = latestPageView.current;

    if (previous?.pathname === pathname) {
      return;
    }

    const pageView = {
      address: buildPageAddress({ pathname, search }),
      pathname,
      referrer:
        previous?.address ??
        buildExternalReferrer({
          origin: window.location.origin,
          referrer: document.referrer,
        }),
    };

    latestPageView.current = pageView;
    pendingPageView.current = pageView;
  });

  useEffect(() => {
    const sendPendingPageView = () => {
      const pageView = pendingPageView.current;

      if (pageView === null || window.umami === undefined) {
        return;
      }

      pendingPageView.current = null;
      void sendPageView(window.umami, pageView);
    };

    notePageView();
    sendPendingPageView();

    if (pendingPageView.current === null) {
      return;
    }

    const script = findScript(scriptSrc);
    script?.addEventListener("load", sendPendingPageView);

    return () => script?.removeEventListener("load", sendPendingPageView);
  }, [pathname, scriptSrc]);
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
      title: document.title,
      url: pageView.address,
    }));
  } catch {
    // A lost page view must never reach the visitor or the error log.
  }
}
