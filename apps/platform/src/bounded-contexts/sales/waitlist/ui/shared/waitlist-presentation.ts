import type {
  WaitlistReducedPricingPlaces,
  WaitlistSnapshot,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";

type WaitlistMode = "closed" | "disabled" | "open" | "unavailable";

type WaitlistPresentationFlags = {
  isClosed: boolean;
  isUnavailable: boolean;
  showsAuthControls: boolean;
  showsBundleOffer: boolean;
};

export type WaitlistPresentation = WaitlistPresentationFlags &
  (
    | { mode: "closed" | "disabled" | "unavailable" }
    | { mode: "open"; reducedPricingPlaces: WaitlistReducedPricingPlaces }
  );

export function presentWaitlist(
  waitlist: WaitlistSnapshot,
): WaitlistPresentation {
  const { reducedPricingPlaces } = waitlist;

  if (!waitlist.enabled) {
    return { ...flagsOf("disabled"), mode: "disabled" };
  }

  if (reducedPricingPlaces === null) {
    return { ...flagsOf("unavailable"), mode: "unavailable" };
  }

  if (reducedPricingPlaces.remaining === 0) {
    return { ...flagsOf("closed"), mode: "closed" };
  }

  return { ...flagsOf("open"), mode: "open", reducedPricingPlaces };
}

function flagsOf(
  mode: WaitlistPresentation["mode"],
): WaitlistPresentationFlags {
  return {
    isClosed: mode === "closed",
    isUnavailable: mode === "unavailable",
    showsAuthControls: mode === "disabled",
    showsBundleOffer: mode === "open",
  };
}
