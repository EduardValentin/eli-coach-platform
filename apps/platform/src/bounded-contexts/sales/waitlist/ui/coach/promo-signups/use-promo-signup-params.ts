import {
  parsePage,
  pathForPageOf,
  setParamUnlessDefault,
  useSearchParamsWriter,
  useTypedSearchText,
} from "~/shared/design-system/lib";
import { useLocation } from "react-router";

import type { PromoSignupRow } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

import {
  ALL_OPTION,
  parsePromoSignupSelection,
  PROMO_SIGNUP_PARAMS,
  type PromoSignupSelection,
} from "./promo-signup-listing";

type PromoSignupParams = PromoSignupSelection & {
  page: number;
  searchText: string;
  changeQuery(value: string): void;
  choosePromo(value: string): void;
  chooseStatus(value: string): void;
  clearFilters(): void;
  pathForPage(page: number): string;
};

export function usePromoSignupParams(
  signups: readonly PromoSignupRow[],
): PromoSignupParams {
  const { pathname } = useLocation();
  const { replaceSearchParams, searchParams } = useSearchParamsWriter();
  const selection = parsePromoSignupSelection(searchParams, signups);

  const chooseFilter = (
    name: string,
    choice: { defaultValue: string; value: string },
  ) => {
    replaceSearchParams((params) => {
      params.delete(PROMO_SIGNUP_PARAMS.page);
      setParamUnlessDefault(params, name, choice);
    });
  };

  const typedQuery = useTypedSearchText(selection.query, (value) =>
    chooseFilter(PROMO_SIGNUP_PARAMS.query, { defaultValue: "", value }),
  );

  const clearFilters = () => {
    replaceSearchParams((params) => {
      for (const name of Object.values(PROMO_SIGNUP_PARAMS)) {
        params.delete(name);
      }
    });
  };

  return {
    ...selection,
    changeQuery: typedQuery.type,
    choosePromo: (value) =>
      chooseFilter(PROMO_SIGNUP_PARAMS.promo, {
        defaultValue: ALL_OPTION,
        value,
      }),
    chooseStatus: (value) =>
      chooseFilter(PROMO_SIGNUP_PARAMS.status, {
        defaultValue: ALL_OPTION,
        value,
      }),
    clearFilters,
    page: parsePage(searchParams.get(PROMO_SIGNUP_PARAMS.page)),
    pathForPage: (page) =>
      pathForPageOf(
        { pageParam: PROMO_SIGNUP_PARAMS.page, pathname, searchParams },
        page,
      ),
    searchText: typedQuery.text,
  };
}
