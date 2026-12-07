import { useCallback, useEffect, useRef, useState } from "react";
import {
  useLocation,
  useSearchParams,
  type NavigateOptions,
} from "react-router";

type ReviseSearchParams = (params: URLSearchParams) => void;

export type SearchParamsWriter = {
  searchParams: URLSearchParams;
  writeSearchParams: (reviseParams: ReviseSearchParams) => void;
  replaceSearchParams: (reviseParams: ReviseSearchParams) => void;
};

/**
 * Writes page state into the URL from a control, and reads back what is there.
 *
 * A control that navigates on every choice has two hazards this handles.
 * `setSearchParams` resolves even its callback form against the parameters of
 * the render that called it, so a choice made before the previous one has
 * rendered would be built on a stale URL and drop it; the last requested search
 * is remembered until the router commits, and revisions build on that. And a
 * choice that changes nothing must not push a history entry, or the visitor
 * presses Back through URLs that all look the same.
 *
 * The pending search is dropped on the location key rather than on the search
 * itself, because an interrupted navigation can settle on the search it started
 * from — leaving a pending value answering for a URL nobody reached, and
 * swallowing every later attempt to make that same choice.
 */
export function useSearchParamsWriter(): SearchParamsWriter {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const pendingSearch = useRef<string | null>(null);

  useEffect(() => {
    pendingSearch.current = null;
  }, [location.key]);

  const commitSearchParams = useCallback(
    (reviseParams: ReviseSearchParams, options: NavigateOptions) => {
      const currentSearch = pendingSearch.current ?? searchParams.toString();
      const nextParams = new URLSearchParams(currentSearch);

      reviseParams(nextParams);

      if (nextParams.toString() === currentSearch) {
        return;
      }

      pendingSearch.current = nextParams.toString();
      setSearchParams(nextParams, options);
    },
    [searchParams, setSearchParams],
  );

  const writeSearchParams = useCallback(
    (reviseParams: ReviseSearchParams) =>
      commitSearchParams(reviseParams, { preventScrollReset: true }),
    [commitSearchParams],
  );

  const replaceSearchParams = useCallback(
    (reviseParams: ReviseSearchParams) =>
      commitSearchParams(reviseParams, {
        preventScrollReset: true,
        replace: true,
      }),
    [commitSearchParams],
  );

  return { replaceSearchParams, searchParams, writeSearchParams };
}

export type TypedSearchText = {
  text: string;
  type: (text: string) => void;
};

type TypedAhead = {
  text: string;
  passedThrough: readonly string[];
};

/**
 * The text a search box shows while what was typed is still on its way into
 * the URL.
 *
 * The URL changes only once a navigation's loaders answer, so a box whose value
 * comes straight from the URL is redrawn with the last committed text after
 * each keystroke until then, and a character typed meanwhile is lost. The box
 * shows what was typed while the URL holds a text the typing passed through,
 * and follows the URL once it holds the typed text or anything else.
 *
 * The typed text is let go in an effect rather than during render: the router
 * renders navigations in transitions, and a transition render that a keystroke
 * interrupts would otherwise hand that keystroke a state that never committed.
 */
export function useTypedSearchText(
  committedText: string,
  writeText: (text: string) => void,
): TypedSearchText {
  const [typedAhead, setTypedAhead] = useState<TypedAhead | null>(null);
  const isAhead =
    typedAhead !== null &&
    typedAhead.text !== committedText &&
    typedAhead.passedThrough.includes(committedText);

  useEffect(() => {
    if (typedAhead !== null && !isAhead) {
      setTypedAhead(null);
    }
  }, [isAhead, typedAhead]);

  const type = (text: string) => {
    setTypedAhead((current) => ({
      passedThrough: current
        ? [...current.passedThrough, current.text, committedText]
        : [committedText],
      text,
    }));
    writeText(text);
  };

  return { text: isAhead ? typedAhead.text : committedText, type };
}
