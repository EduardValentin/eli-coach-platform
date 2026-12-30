import { useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router";

function subscribeToNothing() {
  return () => {};
}

export function useStateCarriedByInAppNavigation(): unknown {
  const { state } = useLocation();
  const reachedInApp = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
  const [carried] = useState<unknown>(() => (reachedInApp ? state : null));

  return carried;
}
