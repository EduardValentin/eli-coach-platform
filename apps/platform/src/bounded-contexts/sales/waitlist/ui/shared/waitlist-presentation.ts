import type {
  WaitlistReducedPricingPlaces,
  WaitlistSnapshot,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";

type WaitlistMode = "closed" | "disabled" | "open" | "unavailable";

export type WaitlistPresentation = {
  isClosed: boolean;
  isUnavailable: boolean;
  mode: WaitlistMode;
  placesRemaining: number | null;
  reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
  showsAuthControls: boolean;
  showsBundleOffer: boolean;
};

export function presentWaitlist(
  waitlist: WaitlistSnapshot,
): WaitlistPresentation {
  const mode = resolveWaitlistMode(waitlist);
  const showsBundleOffer = mode === "open";

  return {
    isClosed: mode === "closed",
    isUnavailable: mode === "unavailable",
    mode,
    placesRemaining: waitlist.enabled
      ? (waitlist.reducedPricingPlaces?.remaining ?? null)
      : null,
    reducedPricingPlaces: showsBundleOffer
      ? waitlist.reducedPricingPlaces
      : null,
    showsAuthControls: !waitlist.enabled,
    showsBundleOffer,
  };
}

function resolveWaitlistMode(waitlist: WaitlistSnapshot): WaitlistMode {
  if (!waitlist.enabled) {
    return "disabled";
  }

  if (waitlist.reducedPricingPlaces === null) {
    return "unavailable";
  }

  return waitlist.reducedPricingPlaces.remaining === 0 ? "closed" : "open";
}
