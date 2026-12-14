import {
  CountedSelect,
  ListingToolbar,
  ListPager,
} from "~/shared/design-system/filters";
import { DeadEndPanel } from "~/shared/design-system/layout";
import { EmptyState, PortalPageHeader } from "~/shared/design-system/portal";
import {
  Button,
  cardVariants,
  SearchField,
} from "~/shared/design-system/primitives";
import { TicketPercent, TicketX } from "lucide-react";

import type { PromoSignupRow } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

import {
  emptySignupsCopy,
  hasActivePromoSignupFilters,
  PROMO_STATUS_FILTER,
  promoCountsOf,
  promoFilterOf,
  promoSignupPageOf,
  signupCountLabel,
  signupsMatching,
  statusCountsOf,
} from "./promo-signup-listing";
import { PromoSignupsTable } from "./promo-signups-table";
import { usePromoSignupParams } from "./use-promo-signup-params";

const SEARCH_FIELD_ID = "promo-search";

export function PromoSignupsUnavailable() {
  return (
    <div className="w-full" data-parity-root="PromoSignupsUnavailable">
      <DeadEndPanel
        description="Your promo sign-ups could not be loaded. Try again in a moment."
        icon={<TicketX aria-hidden="true" size={36} />}
        title="Promo sign-ups unavailable"
      />
    </div>
  );
}

export function PromoSignupsSection({
  signups,
}: {
  signups: readonly PromoSignupRow[];
}) {
  const {
    changeQuery,
    choosePromo,
    chooseStatus,
    clearFilters,
    page,
    pathForPage,
    promo,
    query,
    searchText,
    status,
  } = usePromoSignupParams(signups);
  const selection = { promo, query, status };
  const matching = signupsMatching(signups, selection);
  const view = promoSignupPageOf(matching, page);
  const promoFilter = promoFilterOf(signups);
  const emptyCopy = emptySignupsCopy({ selection, total: signups.length });

  return (
    <div className="w-full" data-parity-root="PromoSignupsSection">
      <PortalPageHeader
        actions={
          <p className="text-text-secondary" data-parity="signup-count">
            {signupCountLabel(matching.length)}
          </p>
        }
        subtitle="Everyone who signed up for a promo."
        title="Promo sign-ups"
      />

      <ListingToolbar
        filters={
          <>
            <CountedSelect
              countParity={(option) => `promo-count-${option}`}
              counts={promoCountsOf(signups, selection)}
              label="Promo"
              labels={promoFilter.labels}
              onChoose={choosePromo}
              options={promoFilter.options}
              triggerParity="promo-filter"
              value={promo}
              width="fixed"
            />
            <CountedSelect
              countParity={(option) => `promo-status-count-${option}`}
              counts={statusCountsOf(signups, selection)}
              label="Status"
              labels={PROMO_STATUS_FILTER.labels}
              onChoose={chooseStatus}
              options={PROMO_STATUS_FILTER.options}
              triggerParity="promo-status-filter"
              value={status}
              width="fixed"
            />
          </>
        }
        search={
          <SearchField
            aria-label="Search sign-ups"
            className="w-full sm:w-72"
            data-parity="promo-search"
            id={SEARCH_FIELD_ID}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder="Search by email"
            value={searchText}
          />
        }
      />

      <div
        className={cardVariants({ variant: "table-panel" })}
        data-parity="signups-table"
      >
        <PromoSignupsTable
          emptyState={
            <EmptyState
              action={
                hasActivePromoSignupFilters(selection) && (
                  <Button onClick={clearFilters} size="sm" variant="outline">
                    Clear filters
                  </Button>
                )
              }
              description={emptyCopy.description}
              icon={TicketPercent}
              title={emptyCopy.title}
            />
          }
          signups={view.items}
        />
      </div>
      {view.pageCount > 1 && (
        <ListPager pathForPage={pathForPage} view={view} />
      )}
    </div>
  );
}
