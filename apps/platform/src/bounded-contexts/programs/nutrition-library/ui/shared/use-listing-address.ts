import {
  parsePage,
  parseSort,
  pathForPageOf,
  setParamOrDelete,
  sortParams,
  useSearchParamsWriter,
  type SortChoice,
  type SortRule,
} from "~/shared/design-system/lib";
import { useLocation } from "react-router";

type ListingAddressRules<SortKey extends string> = {
  filterParams: Readonly<Record<string, string>>;
  listingParams: Readonly<Record<"sort" | "direction" | "page", string>>;
  sortRule: SortRule<SortKey>;
};

type ListingAddress<SortKey extends string> = {
  clearFilters: () => void;
  page: number;
  pathForPage: (page: number) => string;
  reviseFromFirstPage: (revise: (params: URLSearchParams) => void) => void;
  searchParams: URLSearchParams;
  sort: SortChoice<SortKey>;
  writeSort: (next: SortChoice<SortKey>) => void;
};

export function useListingAddress<SortKey extends string>({
  filterParams,
  listingParams,
  sortRule,
}: ListingAddressRules<SortKey>): ListingAddress<SortKey> {
  const { pathname } = useLocation();
  const { replaceSearchParams, searchParams } = useSearchParamsWriter();

  const reviseFromFirstPage = (revise: (params: URLSearchParams) => void) =>
    replaceSearchParams((params) => {
      params.delete(listingParams.page);
      revise(params);
    });

  const writeSort = (next: SortChoice<SortKey>) => {
    const chosen = sortParams(sortRule, next);

    reviseFromFirstPage((params) => {
      setParamOrDelete(params, listingParams.sort, chosen.sort);
      setParamOrDelete(params, listingParams.direction, chosen.dir);
    });
  };

  const clearFilters = () =>
    reviseFromFirstPage((params) => {
      for (const param of Object.values(filterParams)) {
        params.delete(param);
      }
    });

  return {
    clearFilters,
    page: parsePage(searchParams.get(listingParams.page)),
    pathForPage: (page) =>
      pathForPageOf(
        { pageParam: listingParams.page, pathname, searchParams },
        page,
      ),
    reviseFromFirstPage,
    searchParams,
    sort: parseSort(
      sortRule,
      searchParams.get(listingParams.sort),
      searchParams.get(listingParams.direction),
    ),
    writeSort,
  };
}
