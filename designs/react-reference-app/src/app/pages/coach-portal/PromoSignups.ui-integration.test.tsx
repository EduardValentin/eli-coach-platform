import { render, screen, waitFor, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { flushSync } from 'react-dom';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { router } from '../../routes';

vi.mock('../../services/assessmentCallService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/assessmentCallService')>()),
  SIMULATED_LATENCY_MS: 0,
}));

const LOAD_TIMEOUT = { timeout: 4000 };

beforeAll(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  window.history.replaceState({}, '', '/');
});

// Node's Request rejects jsdom's AbortSignal; these navigations load nothing, so they need no signal.
class RequestWithoutSignal extends Request {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(input, { ...init, signal: undefined });
  }
}

beforeAll(() => {
  vi.stubGlobal('Request', RequestWithoutSignal);
});

function renderAt(url: string) {
  window.history.replaceState({}, '', url);
  const appRouter = createMemoryRouter(router.routes, { initialEntries: [url] });
  render(
    <RouterProvider
      router={appRouter}
      flushSync={(update) => {
        flushSync(update);
      }}
    />,
  );
  return { user: userEvent.setup(), appRouter };
}

async function loadedPage(url: string) {
  const rendered = renderAt(url);
  await waitForElementToBeRemoved(
    () => screen.queryByRole('status', { name: 'Loading promo sign-ups' }),
    LOAD_TIMEOUT,
  );
  return rendered;
}

const COLUMNS = ['Email', 'Promo', 'Signed up', 'Status'];

function columnNames() {
  return screen.getAllByRole('columnheader').map((head) => head.textContent);
}

async function chooseStatus(user: ReturnType<typeof userEvent.setup>, status: RegExp) {
  await user.click(screen.getByRole('combobox', { name: 'Status' }));
  await user.click(await screen.findByRole('option', { name: status }));
}

function shownEmails() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent);
}

describe('Promo sign-ups page', () => {
  it('lists the first ten sign-ups with the count and range', async () => {
    // arrange
    // act
    await loadedPage('/coach/promos?session=coach');

    // assert
    expect(screen.getByText('Everyone who signed up for a promo.')).toBeInTheDocument();
    expect(screen.getByText('12 sign-ups')).toBeInTheDocument();
    expect(screen.getByText('Showing 1–10 of 12')).toBeInTheDocument();
    expect(shownEmails()).toHaveLength(10);
  });

  it('reads each sign-up as email, promo, date and status', async () => {
    // arrange
    await loadedPage('/coach/promos?session=coach');

    // act
    const [, first] = screen.getAllByRole('row');

    // assert
    const cells = within(first).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('ana.popescu@example.com');
    expect(cells[1]).toHaveTextContent('Launch waitlist');
    expect(cells[2]).toHaveTextContent('Dec 12, 2026');
    expect(cells[3]).toHaveTextContent('Reduced price');
  });

  it('shows the last two sign-ups on page 2', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');

    // act
    await user.click(screen.getByRole('link', { name: 'Go to page 2' }));

    // assert
    await waitFor(() => expect(shownEmails()).toHaveLength(2));
    expect(shownEmails()[1]).toBe('roxana.vasile@example.com');
  });

  it.each([
    ['999', 'Showing 11–12 of 12'],
    ['0', 'Showing 1–10 of 12'],
  ])('clamps an out-of-range page (%s)', async (page, range) => {
    // arrange
    // act
    await loadedPage(`/coach/promos?session=coach&page=${page}`);

    // assert
    expect(screen.getByText(range)).toBeInTheDocument();
  });

  it('filters by status and drops the page', async () => {
    // arrange
    const { user, appRouter } = await loadedPage('/coach/promos?session=coach&page=2');

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => expect(shownEmails()).toHaveLength(4));
    expect(appRouter.state.location.search).not.toContain('page');
    expect(appRouter.state.location.search).toContain('status=not-confirmed');
  });

  it('clears a search with no match', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');

    // act
    await user.type(screen.getByRole('searchbox', { name: 'Search by email' }), 'zzz');

    // assert
    expect(await screen.findByText('No sign-ups match these filters', { exact: true })).toBeInTheDocument();
    expect(columnNames()).toEqual(COLUMNS);
    const clear = screen.getByRole('button', { name: 'Clear filters' });
    expect(clear).not.toHaveClass('bg-brand-secondary');
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
    await user.click(clear);
    await waitFor(() => expect(shownEmails()).toHaveLength(10));
    expect(screen.getByText('12 sign-ups')).toBeInTheDocument();
  });

  it('says nobody signed up yet when there are no sign-ups', async () => {
    // arrange
    // act
    await loadedPage('/coach/promos?session=coach&promos=empty');

    // assert
    expect(screen.getByText('No promo sign-ups yet', { exact: true })).toBeInTheDocument();
    expect(columnNames()).toEqual(COLUMNS);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
  });

  it('offers to clear filters when a search leaves nothing in an empty list', async () => {
    // arrange
    // act
    await loadedPage('/coach/promos?session=coach&promos=empty&q=x');

    // assert
    expect(screen.getByText('No sign-ups match these filters', { exact: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('shows the unavailable state when the sign-ups cannot be read', async () => {
    // arrange
    renderAt('/coach/promos?session=coach&promos=unavailable');

    // act
    const heading = await screen.findByText('Promo sign-ups unavailable', undefined, LOAD_TIMEOUT);

    // assert
    expect(heading).toBeInTheDocument();
  });

  it('shows the heading, a disabled toolbar and skeleton rows before the sign-ups arrive', async () => {
    // arrange
    // act
    renderAt('/coach/promos?session=coach');

    // assert
    const status = screen.getByRole('status', { name: 'Loading promo sign-ups' });
    const heading = screen.getByRole('heading', { level: 1, name: 'Promo sign-ups' });
    expect(status).not.toContainElement(heading);
    expect(screen.getByRole('combobox', { name: 'Promo' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeDisabled();
    expect(screen.getByRole('searchbox', { name: 'Search by email' })).toBeDisabled();
    const table = within(status).getByRole('table', { hidden: true });
    expect(within(table).getAllByRole('columnheader', { hidden: true })).toHaveLength(4);
    expect(within(table).getAllByRole('row', { hidden: true }).slice(1)).toHaveLength(5);
    expect(document.querySelector('[data-parity-root]')).toBeNull();
    await waitForElementToBeRemoved(status, LOAD_TIMEOUT);
  });

  it('holds the place of the count in the header while loading', async () => {
    // arrange
    // act
    renderAt('/coach/promos?session=coach');

    // assert
    const status = screen.getByRole('status', { name: 'Loading promo sign-ups' });
    const header = screen.getByRole('heading', { level: 1, name: 'Promo sign-ups' }).closest('header');
    expect(header?.querySelector('[data-slot="skeleton"]')).not.toBeNull();
    await waitForElementToBeRemoved(status, LOAD_TIMEOUT);
    expect(screen.getByText('12 sign-ups')).toBeInTheDocument();
    expect(document.querySelector('header [data-slot="skeleton"]')).toBeNull();
  });

  it('hides the pager when everything fits on one page', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => expect(shownEmails()).toHaveLength(4));
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to page 1' })).not.toBeInTheDocument();
    expect(screen.getByText('4 sign-ups')).toBeInTheDocument();
  });

  it('counts each promo in the Promo filter', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');
    const promoCounts = async () => {
      await user.click(screen.getByRole('combobox', { name: 'Promo' }));
      const counts = [
        within(await screen.findByRole('option', { name: /^All promos/ })).getByText(/^\d+$/).textContent,
        within(screen.getByRole('option', { name: /^Launch waitlist/ })).getByText(/^\d+$/).textContent,
      ];
      await user.keyboard('{Escape}');
      return counts;
    };

    // act
    const before = await promoCounts();
    await user.type(screen.getByRole('searchbox', { name: 'Search by email' }), 'ana');
    const afterSearch = await promoCounts();

    // assert
    expect(before).toEqual(['12', '12']);
    expect(afterSearch).toEqual(['4', '4']);
  });

  it('narrows by promo and drops the page', async () => {
    // arrange
    const { user, appRouter } = await loadedPage('/coach/promos?session=coach&page=2');

    // act
    await user.click(screen.getByRole('combobox', { name: 'Promo' }));
    await user.click(await screen.findByRole('option', { name: /^Launch waitlist/ }));

    // assert
    await waitFor(() => expect(appRouter.state.location.search).toContain('promo=all-bundles-launch-1'));
    expect(appRouter.state.location.search).not.toContain('page');
    await waitFor(() => expect(shownEmails()).toHaveLength(10));
  });

  it('keeps both filters at the fixed width', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');
    const triggers = () => [
      screen.getByRole('combobox', { name: 'Promo' }),
      screen.getByRole('combobox', { name: 'Status' }),
    ];

    // act
    await chooseStatus(user, /^Not confirmed/);

    // assert
    await waitFor(() => expect(shownEmails()).toHaveLength(4));
    triggers().forEach((trigger) => expect(trigger).toHaveClass('sm:w-56'));
  });

  it('places each cell in its stack area', async () => {
    // arrange
    await loadedPage('/coach/promos?session=coach');

    // act
    const [, first] = screen.getAllByRole('row');

    // assert
    expect(screen.getByRole('table')).toHaveAttribute('data-layout', 'stack-below-md');
    expect(
      within(first).getAllByRole('cell').map((cell) => cell.getAttribute('data-stack-area')),
    ).toEqual(['primary', 'meta', 'meta', 'aside']);
  });

  it('marks Promos between Assessment calls and Settings in the sidebar as current', async () => {
    // arrange
    await loadedPage('/coach/promos?session=coach');

    // act
    const sidebar = screen.getByRole('complementary', { name: 'Coach portal sidebar' });
    const names = within(sidebar)
      .getAllByRole('link')
      .map((link) => link.textContent);

    // assert
    const index = names.findIndex((name) => name === 'Promos');
    expect(names[index - 1]).toBe('Assessment calls');
    expect(names[index + 1]).toBe('Settings');
    expect(within(sidebar).getByRole('link', { name: 'Promos' })).toHaveAttribute('aria-current', 'page');
  });
});
