import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppProvider } from '../../context/AppContext';
import { AssessmentCallProvider } from '../../context/AssessmentCallContext';
import { CheckinProvider, useCheckins } from '../../context/CheckinContext';
import { ClientJourneyProvider } from '../../context/ClientJourneyContext';
import { NotificationProvider } from '../../context/NotificationContext';
import { CLIENT_PORTAL_LINKS, type ClientPortalLink } from './navigation-links';
import { PORTAL_MAIN_ID, PortalSidebar } from './PortalSidebar';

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
  window.history.replaceState(null, '', '/');
});

type RenderSidebarOptions = {
  links?: readonly ClientPortalLink[];
  search?: string;
  markedHrefs?: readonly string[];
  countByHref?: Readonly<Record<string, number>>;
  checkins?: 'seeded' | 'none';
  pathname?: string;
};

function ClearCheckins() {
  const { clearAllCheckins } = useCheckins();

  useEffect(() => {
    clearAllCheckins();
  }, [clearAllCheckins]);

  return null;
}

function renderSidebar(options: RenderSidebarOptions = {}) {
  const {
    links = CLIENT_PORTAL_LINKS,
    search = '',
    markedHrefs = [],
    countByHref = {},
    checkins = 'seeded',
    pathname = '/',
  } = options;
  window.history.replaceState(null, '', `/${search}`);

  render(
    <MemoryRouter initialEntries={[pathname]}>
      <AppProvider>
          <AssessmentCallProvider>
            <ClientJourneyProvider>
              <NotificationProvider>
                <CheckinProvider>
                  {checkins === 'none' && <ClearCheckins />}
                  <PortalSidebar
                    links={links}
                    markedHrefs={markedHrefs}
                    countByHref={countByHref}
                  />
                  <main id={PORTAL_MAIN_ID} tabIndex={-1}>
                    Dashboard content
                  </main>
                </CheckinProvider>
              </NotificationProvider>
            </ClientJourneyProvider>
          </AssessmentCallProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('PortalSidebar prototype mode', () => {
  it('hides Post-MVP features in MVP mode', () => {
    // arrange
    renderSidebar();

    // act
    const postMvpLinks = [
      'Messages',
      'Nutrition',
      'Cycle',
    ].flatMap((name) => screen.queryAllByRole('link', { name }));

    // assert
    expect(postMvpLinks).toHaveLength(0);
  });

  it('shows Post-MVP features in Post-MVP mode', () => {
    // arrange
    renderSidebar({ search: '?scope=post-mvp' });

    // act
    const postMvpLinks = [
      'Messages',
      'Nutrition',
    ].flatMap((name) => screen.queryAllByRole('link', { name }));

    // assert
    expect(postMvpLinks).not.toHaveLength(0);
  });
});

describe('PortalSidebar attention marker', () => {
  it('marks Resources in the sidebar and on More while she has something new', () => {
    // arrange
    renderSidebar({ markedHrefs: ['/portal/resources'] });

    // act
    const sidebar = screen.getByRole('navigation', { name: 'Client portal navigation' });
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });

    // assert
    expect(within(sidebar).getByRole('link', { name: 'Resources (new)' })).toHaveAttribute(
      'href',
      '/portal/resources',
    );
    expect(within(bar).getByRole('button', { name: 'More (new)' })).toBeInTheDocument();
  });

  it('leaves the links unmarked when nothing is new', () => {
    // arrange
    renderSidebar();

    // act
    const sidebar = screen.getByRole('navigation', { name: 'Client portal navigation' });

    // assert
    expect(within(sidebar).getByRole('link', { name: 'Resources' })).toBeInTheDocument();
  });
});

describe('PortalSidebar waiting count', () => {
  it('counts the check-ins waiting for her on the sidebar link and the tab', () => {
    // arrange
    renderSidebar({ countByHref: { '/portal/checkins': 2 } });

    // act
    const sidebar = screen.getByRole('navigation', { name: 'Client portal navigation' });
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });

    // assert
    expect(
      within(sidebar).getByRole('link', { name: 'Check-ins (2 waiting on you)' }),
    ).toHaveTextContent('2');
    expect(
      within(bar).getByRole('link', { name: 'Check-ins (2 waiting on you)' }),
    ).toHaveTextContent('2');
    expect(within(bar).getByRole('button', { name: 'More' })).toBeInTheDocument();
  });

  it('marks More when a counted link sits in the sheet', () => {
    // arrange
    renderSidebar({ countByHref: { '/portal/resources': 1 } });

    // act
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });

    // assert
    expect(within(bar).getByRole('button', { name: 'More (new)' })).toBeInTheDocument();
  });

  it('shows no count while nothing waits for her', () => {
    // arrange
    renderSidebar({ countByHref: { '/portal/checkins': 0 } });

    // act
    const sidebar = screen.getByRole('navigation', { name: 'Client portal navigation' });

    // assert
    expect(within(sidebar).getByRole('link', { name: 'Check-ins' })).toHaveTextContent(
      /^Check-ins$/,
    );
  });
});

describe('PortalSidebar current page', () => {
  it('marks Program as the current page on an exercise page reached from her program', () => {
    // arrange
    renderSidebar({ pathname: '/portal/exercises/ex-1' });

    // act
    const sidebar = screen.getByRole('navigation', { name: 'Client portal navigation' });
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });

    // assert
    expect(within(sidebar).getByRole('link', { name: 'Program' })).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(within(bar).getByRole('link', { name: 'Program' })).toHaveAttribute('aria-current', 'page');
  });
});

describe('PortalSidebar mobile tabs', () => {
  it('puts Dashboard, Program, Check-ins and Profile on the bar and Resources under More in MVP', () => {
    // arrange
    renderSidebar();

    // act
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });
    const tabNames = within(bar)
      .getAllByRole('link')
      .map((link) => link.textContent);

    // assert
    expect(tabNames).toEqual(['Dashboard', 'Program', 'Check-ins', 'Profile']);
    expect(within(bar).getByRole('button', { name: 'More' })).toBeVisible();
    expect(within(bar).queryByRole('link', { name: 'Resources' })).toBeNull();
  });

  it('caps the bar at four tabs in Post-MVP', () => {
    // arrange
    renderSidebar({ search: '?scope=post-mvp' });

    // act
    const bar = screen.getByRole('navigation', { name: 'Client portal tabs' });
    const tabNames = within(bar)
      .getAllByRole('link')
      .map((link) => link.textContent);

    // assert
    expect(tabNames).toEqual(['Dashboard', 'Program', 'Messages', 'Check-ins']);
  });
});

describe('PortalSidebar landmarks', () => {
  it('names the sidebar, its navigation, the top bar and the tab bar', () => {
    // arrange
    renderSidebar();

    // act
    const sidebar = screen.getByRole('complementary', {
      name: 'Client portal sidebar',
    });

    // assert
    expect(
      within(sidebar).getByRole('navigation', {
        name: 'Client portal navigation',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('banner', { name: 'Client portal top bar' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: 'Client portal tabs' }),
    ).toBeInTheDocument();
  });
});

describe('PortalSidebar More sheet', () => {
  it('opens a sheet titled More holding the remaining links and Sign out', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar();

    // act
    await user.click(screen.getByRole('button', { name: 'More' }));

    // assert
    const sheet = screen.getByRole('dialog', { name: 'More' });
    const sheetNavigation = within(sheet).getByRole('navigation', {
      name: 'Client portal more',
    });
    expect(
      within(sheetNavigation).getByRole('link', { name: 'Resources' }),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();
  });

  it('points More at the open sheet it controls', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar();
    const more = screen.getByRole('button', { name: 'More' });

    // act
    await user.click(more);

    // assert
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(more.getAttribute('aria-controls')).toBe(sheet.id);
  });

  it('closes on Escape and returns focus to More', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar();
    const more = screen.getByRole('button', { name: 'More' });
    await user.click(more);

    // act
    await user.keyboard('{Escape}');

    // assert
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), {
      timeout: 3000,
    });
    await waitFor(() => expect(more).toHaveFocus());
    expect(more).toHaveAttribute('aria-expanded', 'false');
  });

  it('holds no navigation when every link sits on the tab bar', async () => {
    // arrange
    const user = userEvent.setup();
    const tabLinks = CLIENT_PORTAL_LINKS.filter((link) =>
      ['Dashboard', 'Program', 'Check-ins', 'Profile'].includes(link.name),
    );
    renderSidebar({ links: tabLinks });

    // act
    await user.click(screen.getByRole('button', { name: 'More' }));

    // assert
    const sheet = screen.getByRole('dialog', { name: 'More' });
    expect(within(sheet).queryByRole('navigation')).toBeNull();
    expect(
      within(sheet).getByRole('button', { name: 'Sign out' }),
    ).toBeInTheDocument();
  });

  it('closes and focuses the main content once the tab bar is hidden', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar();
    const tabBar = screen.getByRole('navigation', {
      name: 'Client portal tabs',
    });
    await user.click(within(tabBar).getByRole('button', { name: 'More' }));

    // act
    tabBar.style.display = 'none';
    fireEvent(window, new Event('resize'));

    // assert
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), {
      timeout: 3000,
    });
    await waitFor(() =>
      expect(document.getElementById(PORTAL_MAIN_ID)).toHaveFocus(),
    );
  });
});

describe('PortalSidebar next check-in', () => {
  it('shows her next check-in in the sidebar and in the More sheet under their own headings', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar();
    const sidebarHeading = within(
      screen.getByRole('complementary', { name: 'Client portal sidebar' }),
    ).getByRole('heading', { name: 'Next check-in' });

    // act
    await user.click(screen.getByRole('button', { name: 'More' }));

    // assert
    const sheetHeading = within(
      screen.getByRole('dialog', { name: 'More' }),
    ).getByRole('heading', { name: 'Next check-in' });
    expect(sheetHeading.id).not.toBe(sidebarHeading.id);
  });

  it('shows no next check-in in the sidebar or the More sheet while she has none', async () => {
    // arrange
    const user = userEvent.setup();
    renderSidebar({ checkins: 'none' });
    const sidebar = screen.getByRole('complementary', {
      name: 'Client portal sidebar',
    });
    expect(
      within(sidebar).queryByRole('heading', { name: 'Next check-in' }),
    ).toBeNull();

    // act
    await user.click(screen.getByRole('button', { name: 'More' }));

    // assert
    expect(
      within(screen.getByRole('dialog', { name: 'More' })).queryByRole(
        'heading',
        { name: 'Next check-in' },
      ),
    ).toBeNull();
    expect(document.querySelector('[data-parity="sidebar-widget"]')).toBeNull();
    expect(document.querySelector('[data-parity="sheet-widget"]')).toBeNull();
  });
});
