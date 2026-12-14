import type { PropsWithChildren, ReactNode } from "react";

import type { PublicSessionState } from "~/bounded-contexts/access/accounts/public/account";
import { AuthNavActions } from "~/bounded-contexts/access/accounts/ui/public/auth-nav-actions";
import { STORE_PATH } from "~/bounded-contexts/sales/public/paths";
import type { WaitlistPresentation } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";
import { cn, MAIN_CONTENT_ID } from "~/shared/design-system/lib";
import { SkipLink } from "~/shared/design-system/primitives";
import { PRICING_PATH } from "~/surfaces/public-site/paths";

import {
  PublicNavigation,
  type PublicNavigationLink,
  type PublicNavigationVariant,
  type PublicNavigationScrollBehavior,
} from "./public-navigation";
import type { PublicHeaderAppearance } from "./header-appearance";
import { PublicFooter } from "./public-footer";

const publicNavigationLinks = [
  { href: "/", label: "Home" },
  { href: STORE_PATH, label: "Store" },
  { href: PRICING_PATH, label: "Pricing" },
] as const satisfies readonly PublicNavigationLink[];

const HEADER_PLACEMENT_BY_APPEARANCE = {
  solid: "header-solid",
  transparent: "header-transparent",
} as const satisfies Record<PublicHeaderAppearance, string>;

export type PublicContentFrame = "padded" | "full-bleed";

type PublicLayoutProps = PropsWithChildren<{
  contentFrame: PublicContentFrame;
  homepageFooterCta?: ReactNode;
  navigationActions?: ReactNode;
  scrollBehavior: PublicNavigationScrollBehavior;
  session: PublicSessionState;
  storePath: string;
  waitlist: WaitlistPresentation;
}>;

export function PublicLayout(props: PublicLayoutProps) {
  const {
    children,
    contentFrame,
    homepageFooterCta,
    navigationActions,
    scrollBehavior,
    session,
    storePath,
    waitlist,
  } = props;
  // An anonymous visitor sees no Sign In during the waitlist — there is nothing
  // yet for them to sign into — but a visitor who is already signed in keeps
  // her portal link and Sign Out; the cart stays because the free Store is
  // live in both modes.
  const showsAccountControls =
    waitlist.showsAuthControls || session.kind === "authenticated";

  return (
    <div
      className={cn("flex min-h-screen flex-col text-text-primary", {
        "bg-surface-page": scrollBehavior === "solid",
        "bg-surface-subtle": scrollBehavior === "hero-overlay",
      })}
    >
      <SkipLink targetId={MAIN_CONTENT_ID} />
      <PublicNavigation
        actions={(appearance) =>
          showsAccountControls ? (
            <AuthNavActions
              placement={HEADER_PLACEMENT_BY_APPEARANCE[appearance]}
              session={session}
              storePath={storePath}
            >
              {navigationActions}
            </AuthNavActions>
          ) : (
            navigationActions
          )
        }
        links={publicNavigationLinks}
        mobileActions={
          showsAccountControls ? (
            <AuthNavActions
              placement="mobile-menu"
              session={session}
              storePath={storePath}
            />
          ) : undefined
        }
        scrollBehavior={scrollBehavior}
        variant={resolvePublicNavigationVariant(waitlist)}
      />
      <main
        aria-label="Public site content"
        className={cn("min-h-screen min-w-0 flex-1", {
          "mx-auto w-full max-w-stage px-6 pb-12 pt-28 lg:px-12":
            scrollBehavior === "solid" && contentFrame === "padded",
        })}
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
      >
        {children}
      </main>
      <PublicFooter>{homepageFooterCta}</PublicFooter>
    </div>
  );
}

function resolvePublicNavigationVariant(
  waitlist: WaitlistPresentation,
): PublicNavigationVariant {
  return waitlist.mode === "disabled" ? "normal" : "waitlist";
}
