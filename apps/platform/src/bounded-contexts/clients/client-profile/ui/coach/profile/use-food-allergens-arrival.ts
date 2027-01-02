import { useEffect, type RefObject } from "react";
import { useLocation } from "react-router";

import { FOOD_ALLERGENS_FRAGMENT } from "~/bounded-contexts/clients/clients/public/paths";

/** Gives the target the focus when the address names the client's food allergens. */
export function useFoodAllergensArrival(target: RefObject<HTMLElement | null>) {
  const { hash, key } = useLocation();

  useEffect(() => {
    if (hash !== `#${FOOD_ALLERGENS_FRAGMENT}`) return;
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView({ behavior: "instant", block: "center" });
  }, [hash, key, target]);
}
