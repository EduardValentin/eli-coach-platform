import { useEffect, useState, type ReactNode } from 'react';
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
  promoCountsOf,
  promoOptionsOf,
  signupCountLabel,
  signupsMatching,
  statusCountsOf,
  type PromoSelection,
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
const ALL = 'all';
const COLUMNS = ['Email', 'Promo', 'Signed up', 'Status'];
const NO_SELECTION: PromoSelection = { promo: ALL, status: ALL, query: '' };

const STATUS_OPTIONS = [ALL, ...PROMO_STATUSES] as const;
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

type Choose = (param: string, value: string, fallback: string) => void;

function SignupsToolbar({
  signups,
  selection,
  choose,
}: {
  signups: PromoSignup[];
  selection: PromoSelection;
  choose: Choose;
}) {
  const promos = promoOptionsOf(signups);
  const promoLabels: Record<string, string> = {
    [ALL]: 'All promos',
    ...Object.fromEntries(promos.map((promo) => [promo.id, promo.name])),
  };

  return (
    <ListingToolbar
      filters={
        <>
          <CountedSelect
            label="Promo"
            value={selection.promo}
            options={[ALL, ...promos.map((promo) => promo.id)]}
            labels={promoLabels}
            counts={promoCountsOf(signups, selection)}
            onChoose={(promo) => choose(PROMO_PARAM, promo, ALL)}
            parity="promo-filter"
            countParity={(option) => `promo-count-${option}`}
            width="fixed"
          />
          <CountedSelect
            label="Status"
            value={selection.status}
            options={STATUS_OPTIONS}
            labels={STATUS_FILTER_LABELS}
            counts={statusCountsOf(signups, selection)}
            onChoose={(status) => choose(STATUS_PARAM, status, ALL)}
            parity="promo-status-filter"
            countParity={(option) => `promo-status-count-${option}`}
            width="fixed"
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
  );
}

function SignupsHeader() {
  return (
    <TableHeader>
      <TableRow>
        {COLUMNS.map((column) => (
          <TableHead key={column}>{column}</TableHead>
        ))}
      </TableRow>
    </TableHeader>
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
    <TableRow data-parity={`row-${position}`}>
      <TableCell
        stackArea="primary"
        data-parity={hook('email')}
        className="font-medium text-text-primary"
      >
        {signup.email}
      </TableCell>
      <TableCell
        stackArea="meta"
        data-parity={hook('promo')}
        className="text-sm text-text-secondary"
      >
        {signup.promo.name}
      </TableCell>
      <TableCell
        stackArea="meta"
        data-parity={hook('date')}
        className="text-sm text-text-secondary"
      >
        {formatSignupDate(signup.signedUpAt, timeZone)}
      </TableCell>
      <TableCell stackArea="aside" data-parity={hook('status')}>
        <PromoSignupStatusBadge status={signup.status} />
      </TableCell>
    </TableRow>
  );
}

function SignupsTable({
  signups,
  timeZone,
  emptyState,
}: {
  signups: PromoSignup[];
  timeZone: string;
  emptyState: ReactNode;
}) {
  return (
    <Table layout="stack-below-md">
      <SignupsHeader />
      <TableBody>
        {signups.length === 0 ? (
          <TableRow>
            <TableCell colSpan={COLUMNS.length} className="p-0" stackArea="full">
              {emptyState}
            </TableCell>
          </TableRow>
        ) : (
          signups.map((signup, index) => (
            <SignupRow
              key={signup.id}
              signup={signup}
              position={index + 1}
              timeZone={timeZone}
            />
          ))
        )}
      </TableBody>
    </Table>
  );
}

function SkeletonRow() {
  return (
    <TableRow>
      <TableCell stackArea="primary">
        <Skeleton className="h-4 w-52" />
      </TableCell>
      <TableCell stackArea="meta">
        <Skeleton className="inline-block h-4 w-24 align-middle" />
      </TableCell>
      <TableCell stackArea="meta">
        <Skeleton className="inline-block h-4 w-24 align-middle" />
      </TableCell>
      <TableCell stackArea="aside">
        <Skeleton className="h-5.5 w-25" />
      </TableCell>
    </TableRow>
  );
}

function LoadingSignups() {
  return (
    <div className="w-full">
      <PortalPageHeader
        title="Promo sign-ups"
        subtitle="Everyone who signed up for a promo."
        actions={<Skeleton className="h-6 w-20" />}
      />
      <fieldset disabled className="pointer-events-none m-0 min-w-0 border-0 p-0">
        <SignupsToolbar signups={[]} selection={NO_SELECTION} choose={() => {}} />
      </fieldset>
      <div role="status" aria-label="Loading promo sign-ups">
        <TablePanel>
          <Table layout="stack-below-md" aria-hidden="true">
            <SignupsHeader />
            <TableBody>
              {Array.from({ length: LOADING_ROWS }, (_, index) => (
                <SkeletonRow key={index} />
              ))}
            </TableBody>
          </Table>
        </TablePanel>
      </div>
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

  const choose: Choose = (param, value, fallback) => {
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

      <SignupsToolbar signups={signups} selection={selection} choose={choose} />

      <TablePanel parity="signups-table">
        <SignupsTable
          signups={view.items}
          timeZone={timeZone}
          emptyState={
            <EmptyState
              icon={TicketPercent}
              title={emptyCopy.title}
              description={emptyCopy.description}
              action={
                emptyCopy.offersClear ? (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          }
        />
      </TablePanel>
      {view.pageCount > 1 && <ListPager view={view} pathForPage={pathForPage} />}
    </div>
  );
}

export function PromoSignups() {
  const listing = useListing();

  if (listing.state === 'loading') return <LoadingSignups />;
  if (listing.state === 'unavailable') return <PromoSignupsUnavailable />;
  return <PromoSignupsSection signups={listing.signups} />;
}
