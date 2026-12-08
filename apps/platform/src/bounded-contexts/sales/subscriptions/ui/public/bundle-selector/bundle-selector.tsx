import type { CoachingBundleId } from "~/bounded-contexts/sales/subscriptions/domain/coaching-bundle";
import { buttonVariants } from "~/shared/design-system/primitives";
import { Tag } from "lucide-react";
import { motion } from "motion/react";
import { useId, type ReactNode } from "react";

import type { CoachingBundleCard } from "~/bounded-contexts/sales/subscriptions/public/bundle-cards";

import { BundleBenefits } from "./bundle-benefits";
import { BundleCard } from "./bundle-card";

type ReducedPricingPlaces = { remaining: number; total: number };

type PublicBundlePricing =
  | { pricing?: "regular" }
  | { pricing: "waitlist"; reducedPricingPlaces: ReducedPricingPlaces };

type PublicBundleSelectorProps = PublicBundlePricing & {
  cards: readonly CoachingBundleCard[];
  mode: "public";
};

type CheckoutBundleSelectorProps = {
  beforeCheckout?: ReactNode;
  busy?: boolean;
  cards: readonly CoachingBundleCard[];
  disabled?: boolean;
  mode: "checkout";
  note?: ReactNode;
  onChooseBundle: (bundleId: CoachingBundleId) => void;
  pricing?: "regular" | "reduced";
  selectedBundleId: CoachingBundleId | null;
};

type BundleSelectorProps =
  PublicBundleSelectorProps | CheckoutBundleSelectorProps;

const REDUCED_PRICE_BANNER = "Your reduced price — held for you";

export function BundleSelector(props: BundleSelectorProps) {
  const headingId = useId();
  const checkout = props.mode === "checkout" ? props : null;
  const reducedPricingPlaces =
    props.mode === "public" && props.pricing === "waitlist"
      ? props.reducedPricingPlaces
      : null;

  return (
    <div className="mx-auto w-full max-w-4xl" data-parity-root="BundleSelector">
      <h2 className="ui-sr-only" id={headingId}>
        Coaching bundle options
      </h2>
      {reducedPricingPlaces ? (
        <PricingBanner>
          <PricingPill>
            {`Waitlist pricing — only ${reducedPricingPlaces.total} spots at these prices`}
          </PricingPill>
          <p
            className="text-sm font-medium text-brand-secondary-ink tabular-nums"
            data-parity="waitlist-spots-left"
          >
            {`${reducedPricingPlaces.remaining} of ${reducedPricingPlaces.total} spots left`}
          </p>
        </PricingBanner>
      ) : null}
      {checkout?.pricing === "reduced" ? (
        <PricingBanner>
          <PricingPill>{REDUCED_PRICE_BANNER}</PricingPill>
        </PricingBanner>
      ) : null}
      {checkout?.note ? (
        <p className="mx-auto mb-8 max-w-2xl text-center text-sm text-copy-muted">
          {checkout.note}
        </p>
      ) : null}
      <div
        aria-labelledby={checkout ? headingId : undefined}
        className="mb-10 grid grid-cols-1 gap-x-4 gap-y-8 md:grid-cols-3"
        role={checkout ? "radiogroup" : undefined}
      >
        {props.cards.map((card, cardIndex) => (
          <BundleCard
            card={card}
            choice={
              checkout
                ? {
                    isDisabled: checkout.disabled ?? false,
                    isSelected: checkout.selectedBundleId === card.id,
                    onChoose: checkout.onChooseBundle,
                  }
                : undefined
            }
            index={cardIndex}
            key={card.id}
          />
        ))}
      </div>
      <BundleBenefits />
      {checkout && !checkout.disabled ? (
        <CheckoutAction checkout={checkout} />
      ) : null}
    </div>
  );
}

function PricingBanner(props: { children: ReactNode }) {
  return (
    <div className="mb-8 flex flex-col items-center gap-2">
      {props.children}
    </div>
  );
}

function PricingPill(props: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-panel bg-brand-secondary-surface px-4 py-1.5 text-center text-xs font-semibold tracking-wide text-brand-secondary-ink uppercase">
      <Tag aria-hidden="true" className="shrink-0" size={13} /> {props.children}
    </span>
  );
}

function CheckoutAction(props: { checkout: CheckoutBundleSelectorProps }) {
  const { beforeCheckout, busy, selectedBundleId } = props.checkout;

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="flex flex-col items-center"
      initial={{ opacity: 0 }}
      transition={{ delay: 0.4 }}
    >
      {beforeCheckout ? (
        <div className="mb-8 w-full max-w-xl">{beforeCheckout}</div>
      ) : null}
      <button
        aria-busy={busy}
        className={buttonVariants({
          corner: "control",
          elevation: "raised",
          size: "xl",
          variant: "ink",
        })}
        data-parity="continue"
        disabled={!selectedBundleId || busy}
        type="submit"
      >
        {busy ? "Opening checkout…" : "Continue to Checkout"}
      </button>
    </motion.div>
  );
}
