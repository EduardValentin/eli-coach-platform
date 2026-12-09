import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { useEffect } from "react";
import {
  type ClientLoaderFunctionArgs,
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useLocation,
  useMatches,
  useRevalidator,
} from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { PublicFooterCta } from "~/surfaces/public-site/sections/footer-cta/footer-cta";
import {
  StoreCartButton,
  StoreCartDrawer,
} from "~/bounded-contexts/sales/store/ui/public/cart/cart-drawer";
import { StoreCartProvider } from "~/bounded-contexts/sales/store/ui/public/cart/cart-provider";

import { PublicLayout, type PublicContentFrame } from "./public-layout";
import { loader, type PublicLayoutLoaderData } from "./layout.server";

export { loader };

const WAITLIST_REREAD_INTERVAL_MS = 30_000;

type ShellRead = { data: PublicLayoutLoaderData; pathname: string };

let lastShellRead: ShellRead | undefined;

// A failed shell read on a page that already shows a read of the same page keeps
// that read: an error boundary would replace the page the visitor is typing in.
export async function clientLoader({
  request,
  serverLoader,
}: ClientLoaderFunctionArgs) {
  const pathname = new URL(request.url).pathname;

  try {
    const data = await serverLoader<typeof loader>();
    lastShellRead = { data, pathname };

    return data;
  } catch (error) {
    if (lastShellRead?.pathname === pathname) {
      return lastShellRead.data;
    }

    throw error;
  }
}

clientLoader.hydrate = true as const;

// Shared page settings that no query parameter changes: a filter click must not
// re-fetch the shell, or the URL would wait on it. A submission is declined too,
// because a submission must not change what the page shows (PRD Rule 19): a new
// and a repeated signup leave the same page. Anything else re-fetches the shell,
// including the landing page's periodic revalidate() for the waitlist state. The
// root sits that re-read out, so a failed one falls back to the shell's last read
// instead of the root's error page.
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
  const { botDetection, session, storeCurrency, storePath, waitlist } =
    useLoaderData<typeof loader>();
  const location = useLocation();
  const contentFrame = useContentFrame();
  const isHomepage = location.pathname === "/";
  const scrollBehavior = isHomepage ? "hero-overlay" : "solid";
  useLandingWaitlistReread({
    pathname: location.pathname,
    waitlistMode: waitlist.mode,
  });

  const homepageFooterCta = isHomepage ? (
    <PublicFooterCta botDetection={botDetection} waitlist={waitlist} />
  ) : undefined;

  return (
    <StoreCartProvider initialCurrency={storeCurrency}>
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
      <StoreCartDrawer botDetection={botDetection} />
    </StoreCartProvider>
  );
}

function useLandingWaitlistReread(options: {
  pathname: string;
  waitlistMode: WaitlistPresentation["mode"];
}) {
  const { revalidate } = useRevalidator();
  const rereadsWaitlist =
    options.pathname === "/" && options.waitlistMode !== "disabled";

  useEffect(() => {
    if (!rereadsWaitlist) {
      return;
    }

    let timer: ReturnType<typeof setInterval> | undefined;

    function stop() {
      clearInterval(timer);
      timer = undefined;
    }

    function start() {
      stop();
      timer = setInterval(() => {
        void revalidate();
      }, WAITLIST_REREAD_INTERVAL_MS);
    }

    function followVisibility() {
      if (document.visibilityState === "visible") {
        void revalidate();
        start();
      } else {
        stop();
      }
    }

    if (document.visibilityState === "visible") {
      start();
    }

    document.addEventListener("visibilitychange", followVisibility);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", followVisibility);
    };
  }, [rereadsWaitlist, revalidate]);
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
