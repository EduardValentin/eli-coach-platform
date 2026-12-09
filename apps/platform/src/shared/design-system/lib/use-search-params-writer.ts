import { useCallback, useEffect, useRef } from "react";
import {
  useFetchers,
  useLocation,
  useRevalidator,
  useSearchParams,
  type Fetcher,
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
 *
 * A choice made while a submission is unsettled cancels the revalidation that
 * submission would bring: the router trusts the choice's navigation to
 * revalidate every page, but a page that skips revalidation on its own listing
 * parameters does not. Such a choice revalidates the page once every
 * submission has settled.
 */
export function useSearchParamsWriter(): SearchParamsWriter {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const pendingSearch = useRef<string | null>(null);
  const revalidateOnceSubmissionsSettle = useRevalidationAfterSubmissions();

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
      revalidateOnceSubmissionsSettle();
      setSearchParams(nextParams, options);
    },
    [revalidateOnceSubmissionsSettle, searchParams, setSearchParams],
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

function useRevalidationAfterSubmissions(): () => void {
  const hasUnsettledSubmission = useFetchers().some(isUnsettledSubmission);
  const { revalidate } = useRevalidator();
  const isRevalidationPending = useRef(false);

  useEffect(() => {
    if (isRevalidationPending.current && !hasUnsettledSubmission) {
      isRevalidationPending.current = false;
      void revalidate();
    }
  }, [hasUnsettledSubmission, revalidate]);

  return useCallback(() => {
    if (hasUnsettledSubmission) {
      isRevalidationPending.current = true;
    }
  }, [hasUnsettledSubmission]);
}

function isUnsettledSubmission(fetcher: Fetcher): boolean {
  return (
    fetcher.state !== "idle" &&
    fetcher.formMethod !== undefined &&
    fetcher.formMethod.toUpperCase() !== "GET"
  );
}
