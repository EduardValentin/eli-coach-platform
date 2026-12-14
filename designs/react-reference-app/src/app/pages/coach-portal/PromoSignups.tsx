import { useEffect, useState } from 'react';
import { TicketPercent } from 'lucide-react';
import { useLocation, useSearchParams } from 'react-router';
import { CountedSelect } from '../../components/CountedSelect';
import { EmptyState } from '../../components/EmptyState';
import { ListPager } from '../../components/ListPager';
import { ListingToolbar } from '../../components/ListingToolbar';
import { PortalPageHeader } from '../../components/PortalPageHeader';
import { SearchField } from '../../components/SearchField';
import { TablePanel } from '../../components/TablePanel';
import { PromoSignupStatusBadge } from '../../components/coach-portal/PromoSignupStatusBadge';
import { PromoSignupsUnavailable } from '../../components/coach-portal/PromoSignupsUnavailable';
import { Button } from '../../components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/ui/table';
import { useAppState } from '../../context/AppContext';
import {
  PROMO_STATUS_LABELS,
  PROMO_STATUSES,
  emptySignupsCopy,
  formatSignupDate,
  parsePromoSelection,
  promoOptionsOf,
  signupCountLabel,
  signupsMatching,
  statusCountsOf,
  type PromoSignup,
  type PromoSignupStatus,
} from '../../domain/promoSignups';
import { listPromoSignups } from '../../services/promoSignupService';
import { browserTimeZone } from '../../utils/dateFormatters';
import { pageOf, parsePage } from '../../utils/listPaging';

const PROMO_PARAM = 'promo';
const STATUS_PARAM = 'status';
const QUERY_PARAM = 'q';
const PAGE_PARAM = 'page';
const SIGNUPS_PER_PAGE = 10;
const SEARCH_FIELD_ID = 'promo-search';
const LOADING_ROWS = 5;

const STATUS_OPTIONS = ['all', ...PROMO_STATUSES] as const;
const STATUS_FILTER_LABELS: Record<PromoSignupStatus | 'all', string> = {
  all: 'All statuses',
  ...PROMO_STATUS_LABELS,
};

type Listing =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | { state: 'ready'; signups: PromoSignup[] };

function useListing(): Listing {
  const { appState } = useAppState();
  const [listing, setListing] = useState<Listing>({ state: 'loading' });

  useEffect(() => {
    let current = true;
    setListing({ state: 'loading' });
    listPromoSignups(appState.promoSignups).then(
      (signups) => current && setListing({ state: 'ready', signups }),
      () => current && setListing({ state: 'unavailable' }),
    );
    return () => {
      current = false;
    };
  }, [appState.promoSignups]);

  return listing;
}

function PromoFilter({
  promos,
  value,
  onChoose,
}: {
  promos: { id: string; name: string }[];
  value: string;
  onChoose: (promo: string) => void;
}) {
  const chosen = promos.find((promo) => promo.id === value);

  return (
    <Select value={value} onValueChange={onChoose}>
      <SelectTrigger aria-label="Promo" className="w-full" data-parity="promo-filter">
        <SelectValue>{chosen?.name ?? 'All promos'}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All promos</SelectItem>
        {promos.map((promo) => (
          <SelectItem key={promo.id} value={promo.id}>
            {promo.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function SignupRow({
  signup,
  position,
  timeZone,
}: {
  signup: PromoSignup;
  position: number;
  timeZone: string;
}) {
  const hook = (cell: string) => `row-${position}-${cell}`;
  return (
    <TableRow
      role="row"
      data-parity={`row-${position}`}
      className="max-md:grid max-md:grid-cols-[auto_auto_1fr_auto] max-md:px-4 max-md:py-3"
    >
      <TableCell
        role="cell"
        data-parity={hook('email')}
        className="break-all font-medium text-text-primary max-md:col-span-3 max-md:row-start-1 max-md:p-0"
      >
        {signup.email}
      </TableCell>
      <TableCell
        role="cell"
        data-parity={hook('promo')}
        className="text-sm text-text-secondary max-md:row-start-2 max-md:p-0"
      >
        {signup.promo.name}
      </TableCell>
      <TableCell
        role="cell"
        data-parity={hook('date')}
        className="text-sm text-text-secondary max-md:row-start-2 max-md:p-0"
      >
        <span aria-hidden="true" className="whitespace-pre md:hidden">
          {' · '}
        </span>
        {formatSignupDate(signup.signedUpAt, timeZone)}
      </TableCell>
      <TableCell
        role="cell"
        data-parity={hook('status')}
        className="max-md:col-start-4 max-md:row-start-1 max-md:justify-self-end max-md:p-0"
      >
        <PromoSignupStatusBadge status={signup.status} />
      </TableCell>
    </TableRow>
  );
}

function SignupsTable({
  signups,
  timeZone,
}: {
  signups: PromoSignup[];
  timeZone: string;
}) {
  return (
    <Table role="table">
      <TableHeader role="rowgroup">
        <TableRow role="row" className="max-md:sr-only">
          <TableHead role="columnheader">Email</TableHead>
          <TableHead role="columnheader">Promo</TableHead>
          <TableHead role="columnheader">Signed up</TableHead>
          <TableHead role="columnheader">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody role="rowgroup">
        {signups.map((signup, index) => (
          <SignupRow
            key={signup.id}
            signup={signup}
            position={index + 1}
            timeZone={timeZone}
          />
        ))}
      </TableBody>
    </Table>
  );
}

function LoadingSignups() {
  return (
    <div role="status" aria-label="Loading promo sign-ups">
      <PortalPageHeader
        title="Promo sign-ups"
        subtitle="Everyone who signed up for a promo."
      />
      <TablePanel>
        <div className="grid gap-4 p-4" aria-hidden="true">
          <Skeleton className="h-5 w-full" />
          {Array.from({ length: LOADING_ROWS }, (_, index) => (
            <Skeleton key={index} className="h-10 w-full" />
          ))}
        </div>
      </TablePanel>
    </div>
  );
}

function PromoSignupsSection({ signups }: { signups: PromoSignup[] }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname, search } = useLocation();
  const timeZone = browserTimeZone();

  const selection = parsePromoSelection(searchParams, signups);
  const matching = signupsMatching(signups, selection);
  const view = pageOf(matching, {
    page: parsePage(searchParams.get(PAGE_PARAM)),
    perPage: SIGNUPS_PER_PAGE,
  });
  const emptyCopy = emptySignupsCopy({ total: signups.length, selection });

  const choose = (param: string, value: string, fallback: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === fallback) next.delete(param);
    else next.set(param, value);
    next.delete(PAGE_PARAM);
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    const next = new URLSearchParams(searchParams);
    [PROMO_PARAM, STATUS_PARAM, QUERY_PARAM, PAGE_PARAM].forEach((param) =>
      next.delete(param),
    );
    setSearchParams(next, { replace: true });
  };

  const pathForPage = (page: number) => {
    const next = new URLSearchParams(search);
    if (page === 1) next.delete(PAGE_PARAM);
    else next.set(PAGE_PARAM, String(page));
    const query = next.toString();
    return query.length > 0 ? `${pathname}?${query}` : pathname;
  };

  return (
    <div className="w-full" data-parity-root="PromoSignupsSection">
      <PortalPageHeader
        title="Promo sign-ups"
        subtitle="Everyone who signed up for a promo."
        actions={
          <p className="text-text-secondary" data-parity="signup-count">
            {signupCountLabel(matching.length)}
          </p>
        }
      />

      <ListingToolbar
        filters={
          <>
            <PromoFilter
              promos={promoOptionsOf(signups)}
              value={selection.promo}
              onChoose={(promo) => choose(PROMO_PARAM, promo, 'all')}
            />
            <CountedSelect
              label="Status"
              value={selection.status}
              options={STATUS_OPTIONS}
              labels={STATUS_FILTER_LABELS}
              counts={statusCountsOf(signups, selection)}
              onChoose={(status) => choose(STATUS_PARAM, status, 'all')}
              parity="promo-status-filter"
              countParity={(option) => `promo-status-count-${option}`}
            />
          </>
        }
        search={
          <SearchField
            id={SEARCH_FIELD_ID}
            aria-label="Search sign-ups"
            data-parity="promo-search"
            placeholder="Search by email"
            className="w-full sm:w-72"
            value={selection.query}
            onChange={(event) => choose(QUERY_PARAM, event.target.value, '')}
          />
        }
      />

      <TablePanel parity="signups-table">
        {matching.length === 0 ? (
          <EmptyState
            icon={TicketPercent}
            title={emptyCopy.title}
            description={emptyCopy.description}
            action={
              emptyCopy.offersClear ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <SignupsTable signups={view.items} timeZone={timeZone} />
            <div className="px-4 pb-4">
              <ListPager view={view} pathForPage={pathForPage} />
            </div>
          </>
        )}
      </TablePanel>
    </div>
  );
}

export function PromoSignups() {
  const listing = useListing();

  if (listing.state === 'loading') return <LoadingSignups />;
  if (listing.state === 'unavailable') return <PromoSignupsUnavailable />;
  return <PromoSignupsSection signups={listing.signups} />;
}
