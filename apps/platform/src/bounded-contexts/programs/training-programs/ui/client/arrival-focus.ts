import { useEffect, type RefObject } from "react";
import { useLocation } from "react-router";

export function useArrivalFocus(heading: RefObject<HTMLHeadingElement | null>) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [pathname, heading]);
}
