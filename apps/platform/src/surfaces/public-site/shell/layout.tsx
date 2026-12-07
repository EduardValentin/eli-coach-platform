import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import {
  Outlet,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useLocation,
  useMatches,
} from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import { PublicFooterCta } from "~/surfaces/public-site/sections/footer-cta/footer-cta";
import {
  StoreCartButton,
  StoreCartDrawer,
} from "~/bounded-contexts/sales/store/ui/public/cart/cart-drawer";
import { StoreCartProvider } from "~/bounded-contexts/sales/store/ui/public/cart/cart-provider";

import { PublicLayout, type PublicContentFrame } from "./public-layout";
import { loader } from "./layout.server";

export { loader };

// Shared page settings that no query parameter changes: a filter click must not
// re-fetch the shell, or the URL would wait on it. A submission is declined too,
// because a submission must not change what the page shows (PRD Rule 19): a new
// and a repeated signup leave the same page. Anything else is an explicit revalidate().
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
