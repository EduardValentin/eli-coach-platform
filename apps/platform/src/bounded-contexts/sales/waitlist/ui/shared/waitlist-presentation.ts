import type {
  WaitlistReducedPricingPlaces,
  WaitlistSnapshot,
} from "~/bounded-contexts/sales/waitlist/domain/waitlist";

type WaitlistMode = "closed" | "disabled" | "limited" | "open" | "unavailable";

type WaitlistAvailabilityStatus = { label: string; tone: "closed" | "open" };

export type WaitlistPresentation = {
  availabilityStatus: WaitlistAvailabilityStatus | null;
  isClosed: boolean;
  isUnavailable: boolean;
  mode: WaitlistMode;
  reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
  showsAuthControls: boolean;
  showsBundleOffer: boolean;
};

const availabilityStatusLabels = {
  available: "Reduced-price spots available",
  closed: "Reduced-price spots closed",
  limited: "Limited spots",
} as const;

export function presentWaitlist(
  waitlist: WaitlistSnapshot,
): WaitlistPresentation {
  const mode = resolveWaitlistMode(waitlist);
  const showsBundleOffer = mode === "open" || mode === "limited";

  return {
    availabilityStatus: resolveAvailabilityStatus(waitlist),
    isClosed: mode === "closed",
    isUnavailable: mode === "unavailable",
    mode,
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

  if (waitlist.availability === null) {
    return "unavailable";
  }

  if (waitlist.availability === "available") {
    return "open";
  }

  return waitlist.availability;
}

function resolveAvailabilityStatus(
  waitlist: WaitlistSnapshot,
): WaitlistAvailabilityStatus | null {
  if (!waitlist.enabled || waitlist.availability === null) {
    return null;
  }

  return {
    label: availabilityStatusLabels[waitlist.availability],
    tone: waitlist.availability === "closed" ? "closed" : "open",
  };
}
