import {
  startTransition,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { useFetcher, useRevalidator } from "react-router";

type SwapGroupRequestHandling<Outcome extends { status: string }> = {
  outcomeOf: (answer: unknown) => Outcome;
  onSettled: (outcome: Outcome) => void;
};

const STALE_PAGE_STATUSES = ["refused", "not-found"];

export function useSwapGroupRequest<Outcome extends { status: string }>({
  outcomeOf,
  onSettled,
}: SwapGroupRequestHandling<Outcome>) {
  const { data, state, submit } = useFetcher<unknown>();
  const { revalidate } = useRevalidator();
  const [pending, setPending] = useState(false);
  const settledAnswer = useRef<unknown>(undefined);

  const settle = useEffectEvent((outcome: Outcome) => {
    setPending(false);
    onSettled(outcome);
  });

  // The outcome is handed over once the page shows what the server holds. The
  // router has read the page again by the time a request that went through
  // leaves the fetcher idle. It does not after a refusal, which comes from a
  // change the page has not read. The router shows what it read again in a
  // transition, so the outcome joins that transition rather than overtake it.
  const readAnswer = useEffectEvent((answer: unknown) => {
    const outcome = outcomeOf(answer);

    if (STALE_PAGE_STATUSES.includes(outcome.status)) {
      void revalidate().finally(() => startTransition(() => settle(outcome)));
    } else {
      settle(outcome);
    }
  });

  useEffect(() => {
    if (
      state !== "idle" ||
      data === undefined ||
      data === settledAnswer.current
    ) {
      return;
    }

    settledAnswer.current = data;
    readAnswer(data);
  }, [data, state]);

  const send = (...request: Parameters<typeof submit>) => {
    if (pending) return;

    setPending(true);
    void submit(...request);
  };

  return { pending, send };
}
