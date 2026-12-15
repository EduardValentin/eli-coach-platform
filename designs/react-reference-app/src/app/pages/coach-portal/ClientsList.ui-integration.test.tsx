import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientProfilePage } from './ClientProfilePage';
import { ClientsList } from './ClientsList';
import { AppProvider } from '../../context/AppContext';
import { AssessmentCallProvider } from '../../context/AssessmentCallContext';
import { CheckinProvider } from '../../context/CheckinContext';
import { NotificationProvider } from '../../context/NotificationContext';
import { ClientJourneyProvider } from '../../context/ClientJourneyContext';
import { TrainingProvider } from '../../context/TrainingContext';
import { UnitPreferencesProvider } from '../../context/UnitPreferencesContext';
import { DevToggle } from '../../components/DevToggle';

const NOW = new Date(2026, 8, 21, 12, 0, 0);

beforeAll(() => {
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => 'blob:avatar'),
  });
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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState({}, '', '/');
});

function LocationProbe() {
  const { search } = useLocation();
  return <p data-testid="location-probe">{search}</p>;
}

function renderAt(url: string) {
  window.history.replaceState({}, '', url);

  render(
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <TrainingProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <NotificationProvider>
                <CheckinProvider>
                  <ClientsList />
                  <DevToggle />
                  <LocationProbe />
                </CheckinProvider>
                </NotificationProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
        </TrainingProvider>
      </AppProvider>
    </MemoryRouter>,
  );

  return userEvent.setup();
}

function renderProfileThenList() {
  const url = '/coach/clients/ac-demo-client-1/profile?session=coach&jstage=approved';
  window.history.replaceState({}, '', url);
  render(
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <UnitPreferencesProvider>
          <TrainingProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <NotificationProvider>
                  <CheckinProvider>
                    <Routes>
                      <Route path="/coach/clients" element={<ClientsList />} />
                      <Route path="/coach/clients/:id/profile" element={<ClientProfilePage />} />
                    </Routes>
                    <Link to="/coach/clients">open the clients list</Link>
                  </CheckinProvider>
                </NotificationProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
          </TrainingProvider>
        </UnitPreferencesProvider>
      </AppProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

function renderList(urlQuery = '') {
  return renderAt(
    `/coach/clients?scope=post-mvp&${urlQuery.replace(/^\?/, '')}`,
  );
}

function renderMvpList(urlQuery = '') {
  return renderAt(`/coach/clients?${urlQuery.replace(/^\?/, '')}`);
}

function currentSearch(): string {
  return screen.getByTestId('location-probe').textContent ?? '';
}

function rowFor(name: string): HTMLElement {
  const cell = screen.getByText(name).closest('tr');
  if (!cell) throw new Error(`No row for ${name}`);
  return cell;
}

function listedNames(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent ?? '');
}

function orderedNames(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => {
      const nameCell = within(row).getAllByRole('cell')[0];
      return nameCell.querySelector('p')?.textContent ?? '';
    });
}

function statusSelect(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Status' });
}

async function chooseStatusOption(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
) {
  await user.click(statusSelect());
  await user.click(await screen.findByRole('option', { name }));
}

function headerButton(label: string): HTMLElement {
  return screen.getByRole('button', { name: label });
}

describe('the coach clients list', () => {
  it('lists a client as soon as she has paid, with her bundle and the day she paid', () => {
    // arrange
    renderList('?jstage=invited');

    // assert
    const row = rowFor('Jane Doe');
    expect(within(row).getByText('Invited')).toBeInTheDocument();
    expect(within(row).getByText('3 months')).toBeInTheDocument();
    expect(
      within(row).getByText(/^[A-Z][a-z]{2} \d{2}, \d{4}$/),
    ).toBeInTheDocument();
  });

  it('lists a client who is still onboarding with her name, email and onboarding status', () => {
    // arrange
    renderList('?jstage=submitted');

    // assert
    const row = rowFor('Jane Doe');
    expect(within(row).getByText('jane@example.com')).toBeInTheDocument();
    expect(within(row).getByText('Awaiting review')).toBeInTheDocument();
    expect(within(row).queryByText('Immediate start')).not.toBeInTheDocument();
  });

  it('keeps the day a waiting client starts off her row', () => {
    // arrange
    renderList('?jstage=submitted&jstart=waiting');

    // assert
    expect(
      within(rowFor('Jane Doe')).queryByText(/^After the 14 days \(/),
    ).not.toBeInTheDocument();
  });

  it('names the row arrow after the review waiting on the coach', () => {
    // arrange
    renderList('?jstage=submitted');

    // assert
    const row = rowFor('Jane Doe');
    expect(within(row).getAllByRole('link')).toHaveLength(1);
    expect(
      within(row).getByRole('link', { name: 'Review onboarding for Jane Doe' }),
    ).toHaveAttribute('href', '/coach/clients/c1');
  });

  it('keeps the review wording off a row she has not sent yet', () => {
    // arrange
    renderList('?jstage=onboarding');

    // assert
    const row = rowFor('Jane Doe');
    expect(
      within(row).queryByRole('link', { name: /^Review onboarding/ }),
    ).not.toBeInTheDocument();
    expect(
      within(row).getByRole('link', { name: 'View details for Jane Doe' }),
    ).toHaveAttribute('href', '/coach/clients/c1');
  });

  it('keeps an onboarding client out of the roster rows she has not reached yet', () => {
    // arrange
    renderList('?jstage=submitted');

    // act
    const names = listedNames();

    // assert
    expect(names.filter((name) => name.includes('Jane Doe'))).toHaveLength(1);
    expect(
      within(rowFor('Jane Doe')).getByRole('link', {
        name: 'Review onboarding for Jane Doe',
      }),
    ).toBeInTheDocument();
  });

  it.each([
    ['?jstage=paid', 'Invited'],
    ['?jstage=invited', 'Invited'],
    ['?jstage=account-created', 'Onboarding'],
    ['?jstage=onboarding', 'Onboarding'],
    ['?jstage=submitted', 'Awaiting review'],
    ['?jstage=reviewing', 'In review'],
    ['?jstage=needs-details', 'Needs details'],
    ['?jstage=approved', 'Approved'],
    ['?jstage=program-ready', 'Active'],
    ['?jstage=review-call-scheduled', 'Active'],
    ['?jstage=program-ready&jsub=cancelled', 'Cancelled'],
    ['?jstage=program-ready&jsub=ended', 'Inactive'],
  ])('reads %s back as %s on her row', (urlQuery, status) => {
    // arrange
    renderList(urlQuery);

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(within(row).getByText(status)).toBeInTheDocument();
  });

  it('keeps the roster tags in the one status vocabulary', () => {
    // arrange
    renderList();

    // act
    const rows = ['Jessica Alba', 'Emma Stone', 'Sarah Jenkins', 'Mia Thermopolis'].map(rowFor);

    // assert
    expect(within(rows[0]).getByText('Active')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Approved')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Awaiting review')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Invited')).toBeInTheDocument();
  });

  it('lists clients newest joined first by default', () => {
    // arrange
    renderList('?jstage=held');

    // act
    const names = orderedNames();

    // assert
    expect(names).toEqual([
      'Mia Thermopolis',
      'Andreea Popescu',
      'Sarah Jenkins',
      'Emma Stone',
      'Jessica Alba',
    ]);
  });

  it('flips the join date direction when its header is clicked', async () => {
    // arrange
    const user = renderList('?jstage=held');

    // act
    await user.click(headerButton('Join date'));

    // assert
    expect(orderedNames()).toEqual([
      'Jessica Alba',
      'Emma Stone',
      'Sarah Jenkins',
      'Andreea Popescu',
      'Mia Thermopolis',
    ]);
  });

  it('sorts by client name A to Z, then Z to A on a second click', async () => {
    // arrange
    const user = renderList('?jstage=held');

    // act
    await user.click(headerButton('Client'));

    // assert
    expect(orderedNames()).toEqual([
      'Andreea Popescu',
      'Emma Stone',
      'Jessica Alba',
      'Mia Thermopolis',
      'Sarah Jenkins',
    ]);

    // act
    await user.click(headerButton('Client'));

    // assert
    expect(orderedNames()).toEqual([
      'Sarah Jenkins',
      'Mia Thermopolis',
      'Jessica Alba',
      'Emma Stone',
      'Andreea Popescu',
    ]);
  });

  it('keeps the status count badges scoped to the search, ignoring the chosen status', async () => {
    // arrange
    const user = renderList('?jstage=held');
    await chooseStatusOption(user, 'Active 1');
    await user.type(
      screen.getByRole('searchbox', { name: 'Search by name or email' }),
      'jenkins',
    );

    // act
    await user.click(statusSelect());

    // assert
    expect(
      await screen.findByRole('option', { name: 'All statuses 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Awaiting review 1' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Active 0' }),
    ).toBeInTheDocument();
  });

  it('clears the status and search but keeps the sort', async () => {
    // arrange
    const user = renderList('?jstage=held');
    await user.click(headerButton('Client'));
    await chooseStatusOption(user, 'Active 1');
    await user.type(
      screen.getByRole('searchbox', { name: 'Search by name or email' }),
      'zzz',
    );
    expect(screen.getByText('No clients found')).toBeInTheDocument();

    // act
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    // assert
    expect(statusSelect()).toHaveTextContent('All statuses');
    expect(
      screen.getByRole('searchbox', { name: 'Search by name or email' }),
    ).toHaveValue('');
    expect(currentSearch()).toContain('sort=name');
    expect(currentSearch()).not.toMatch(/[?&]status=/);
    expect(currentSearch()).not.toMatch(/[?&]q=/);
  });

  it('lists only the journey clients in the MVP prototype', () => {
    // arrange
    renderMvpList('?jstage=submitted');

    // act
    const names = orderedNames();

    // assert
    expect(names).toEqual(['Andreea Popescu', 'Jane Doe']);
    expect(
      screen.queryByRole('button', { name: 'Terminate' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument();
  });

  it('counts only the journey clients in the MVP prototype', async () => {
    // arrange
    const user = renderMvpList('?jstage=submitted');

    // act
    await user.click(statusSelect());

    // assert
    expect(
      await screen.findByRole('option', { name: 'All statuses 2' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Inactive 0' })).toBeInTheDocument();
  });

  it('lists the static roster clients as well in the Post-MVP prototype', () => {
    // arrange
    renderList('?jstage=held');

    // act
    const names = orderedNames();

    // assert
    expect(names).toContain('Sarah Jenkins');
    expect(
      screen.queryByRole('button', { name: 'Terminate' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Remove' }),
    ).not.toBeInTheDocument();
  });

  it('flags a client who still needs her refund beside her status', () => {
    // arrange
    renderMvpList('?jstage=submitted&jrefund=due');

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(within(row).getByText('Inactive')).toBeInTheDocument();
    expect(within(row).getByText('Needs refund')).toBeInTheDocument();
  });

  it('keeps flagging a partly refunded client', () => {
    // arrange
    renderMvpList('?jstage=submitted&jrefund=part-refunded');

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(within(row).getByText('Needs refund')).toBeInTheDocument();
  });

  it('drops the flag once her refund is settled', () => {
    // arrange
    renderMvpList('?jstage=submitted&jrefund=refunded');

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(within(row).getByText('Inactive')).toBeInTheDocument();
    expect(within(row).queryByText('Needs refund')).not.toBeInTheDocument();
  });

  it('offers to view, not review, a client whose coaching has ended', () => {
    // arrange
    renderMvpList('?jstage=submitted&jsub=ended');

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(
      within(row).getByRole('link', { name: 'View details for Jane Doe' }),
    ).toBeInTheDocument();
  });

  it('shows a client who cancelled without a refund as Cancelled', () => {
    // arrange
    renderMvpList('?jstage=submitted&jsub=cancelled');

    // act
    const row = rowFor('Jane Doe');

    // assert
    expect(within(row).getByText('Cancelled')).toBeInTheDocument();
    expect(within(row).queryByText('Needs refund')).not.toBeInTheDocument();
  });

  it('flags the refund from the Dev Toggle', async () => {
    // arrange
    const user = renderMvpList('?jstage=submitted');
    await user.click(screen.getByRole('button', { name: 'Open Dev Toggle' }));
    await user.click(screen.getByRole('tab', { name: 'Journey' }));

    // act
    await user.click(screen.getByRole('combobox', { name: 'Refund' }));
    await user.click(await screen.findByRole('option', { name: 'Due' }));

    // assert
    expect(
      within(rowFor('Jane Doe')).getByText('Needs refund'),
    ).toBeInTheDocument();
    expect(window.location.search).toContain('jrefund=due');
    expect(window.location.search).toContain('jsub=ended');
  });

  it('shows the no-clients empty state when the URL empties the roster', () => {
    // arrange
    renderList('?jstage=held&jroster=empty');

    // assert
    expect(screen.getByText('No clients yet')).toBeInTheDocument();
    expect(
      screen.getByText('Clients appear here once they pay for a bundle.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Clear filters' }),
    ).not.toBeInTheDocument();
  });

  it('shows the clients-unavailable dead end when the URL fails the roster', () => {
    // arrange
    renderMvpList('?jroster=unavailable');

    // assert
    expect(
      screen.getByRole('heading', { level: 1, name: 'Clients unavailable' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your clients could not be loaded. Try again in a moment.',
    );
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('fails the roster from the Dev Toggle', async () => {
    // arrange
    const user = renderMvpList('?jstage=submitted');
    await user.click(screen.getByRole('button', { name: 'Open Dev Toggle' }));
    await user.click(screen.getByRole('tab', { name: 'Coach' }));

    // act
    await user.click(screen.getByRole('combobox', { name: 'Clients roster' }));
    await user.click(
      await screen.findByRole('option', { name: 'Clients unavailable' }),
    );

    // assert
    expect(
      screen.getByRole('heading', { level: 1, name: 'Clients unavailable' }),
    ).toBeInTheDocument();
    expect(window.location.search).toContain('jroster=unavailable');
  });

  it('empties the roster from the Dev Toggle and restores it', async () => {
    // arrange
    const user = renderMvpList('?jstage=submitted');
    await user.click(screen.getByRole('button', { name: 'Open Dev Toggle' }));
    await user.click(screen.getByRole('tab', { name: 'Coach' }));

    // act
    await user.click(screen.getByRole('combobox', { name: 'Clients roster' }));
    await user.click(await screen.findByRole('option', { name: 'Empty' }));

    // assert
    expect(screen.getByText('No clients yet')).toBeInTheDocument();
    expect(window.location.search).toContain('jroster=empty');

    // act
    await user.click(screen.getByRole('combobox', { name: 'Clients roster' }));
    await user.click(await screen.findByRole('option', { name: 'Seeded' }));

    // assert
    expect(screen.queryByText('No clients yet')).not.toBeInTheDocument();
    expect(orderedNames()).toEqual(['Andreea Popescu', 'Jane Doe']);
    expect(window.location.search).not.toContain('jroster');
  });
});

describe('her picture on the clients list', () => {
  it('shows the picture uploaded on her profile in her row', async () => {
    // arrange
    const user = renderProfileThenList();
    await user.upload(screen.getByLabelText('Upload picture'), new File(['avatar'], 'avatar.png', { type: 'image/png' }));
    await screen.findByLabelText('Change picture', {}, { timeout: 3000 });

    // act
    await user.click(screen.getByRole('link', { name: 'open the clients list' }));

    // assert
    expect(rowFor('Jane Doe').querySelector('img')).toHaveAttribute('src', 'blob:avatar');
    expect(rowFor('Andreea Popescu').querySelector('img')).toBeNull();
  });
});
