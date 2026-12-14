import { render, screen, waitFor, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { flushSync } from 'react-dom';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { router } from '../../routes';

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
    await user.click(screen.getByRole('combobox', { name: 'Status' }));
    await user.click(await screen.findByRole('option', { name: /^Not confirmed/ }));

    // assert
    await waitFor(() => expect(shownEmails()).toHaveLength(4));
    expect(appRouter.state.location.search).not.toContain('page');
    expect(appRouter.state.location.search).toContain('status=not-confirmed');
  });

  it('clears a search with no match', async () => {
    // arrange
    const { user } = await loadedPage('/coach/promos?session=coach');

    // act
    await user.type(screen.getByRole('searchbox', { name: 'Search sign-ups' }), 'zzz');

    // assert
    expect(await screen.findByText('No sign-ups match these filters.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(shownEmails()).toHaveLength(10));
  });

  it('says nobody signed up yet when there are no sign-ups', async () => {
    // arrange
    // act
    await loadedPage('/coach/promos?session=coach&promos=empty');

    // assert
    expect(screen.getByText('No promo sign-ups yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('offers to clear filters when a search leaves nothing in an empty list', async () => {
    // arrange
    // act
    await loadedPage('/coach/promos?session=coach&promos=empty&q=x');

    // assert
    expect(screen.getByText('No sign-ups match these filters.')).toBeInTheDocument();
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

  it('shows a loading skeleton before the sign-ups arrive', () => {
    // arrange
    // act
    renderAt('/coach/promos?session=coach');

    // assert
    expect(screen.getByRole('status', { name: 'Loading promo sign-ups' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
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
