import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider, useAppState } from '../../context/AppContext';
import { AssessmentCallProvider } from '../../context/AssessmentCallContext';
import { ClientJourneyProvider, useClientJourneys } from '../../context/ClientJourneyContext';
import { ProgramProvider } from '../../context/ProgramContext';
import { TrainingProvider, useTraining } from '../../context/TrainingContext';
import { UnitPreferencesProvider } from '../../context/UnitPreferencesContext';
import { workStartDate } from '../../domain/coachingSubscription';
import { TWO_VERSIONS_WHAT_CHANGED } from '../../services/programSamples';
import { formatJourneyDate } from '../../utils/journeyLabels';
import { ClientProgram } from './ClientProgram';

const WEDNESDAY_OF_WEEK_ONE = new Date(2026, 8, 23, 10);
const AFTER_THE_PLAN = new Date(2026, 11, 10, 10);

beforeAll(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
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
  vi.setSystemTime(WEDNESDAY_OF_WEEK_ONE);
});

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

type Hooks = { app: ReturnType<typeof useAppState>; training: ReturnType<typeof useTraining>; journeys: ReturnType<typeof useClientJourneys> };
let hooks: Hooks;

function Probe() {
  hooks = { app: useAppState(), training: useTraining(), journeys: useClientJourneys() };
  return null;
}

function programTree(url: string) {
  return (
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <TrainingProvider>
          <UnitPreferencesProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <ProgramProvider>
                  <Probe />
                  <Routes>
                    <Route element={<ClientProgram />} path="/portal/program" />
                    <Route element={<p>document page</p>} path="/portal/program/document" />
                  </Routes>
                </ProgramProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
          </UnitPreferencesProvider>
        </TrainingProvider>
      </AppProvider>
    </MemoryRouter>
  );
}

function renderProgram(seed: string, extra = '') {
  const url = `/portal/program?session=client&pseed=${seed}&jstage=program-ready${extra}`;
  window.history.replaceState({}, '', url);
  const { rerender } = render(programTree(url));
  return { rerender: () => rerender(programTree(url)) };
}

function renderAt(search: string) {
  const url = `/portal/program${search}`;
  window.history.replaceState({}, '', url);
  render(programTree(url));
}

function archiveInLibrary(name: string) {
  const exercise = hooks.training.exercises.find(candidate => candidate.name === name);
  if (!exercise) throw new Error(`no ${name} in the library`);
  act(() => {
    hooks.training.archiveExercise(exercise.id);
  });
}

function follows(earlier: HTMLElement, later: HTMLElement): boolean {
  return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('the client Program page', () => {
  it('answers what to do today on the first screen, with the plan after the week', async () => {
    // arrange
    renderProgram('published');

    // act
    const heading = await screen.findByRole('heading', { level: 1, name: 'Program' });

    // assert
    expect(heading).toBeInTheDocument();
    const week = screen.getByRole('region', { name: /^Week 1 of 11/ });
    const today = within(week).getByRole('tab', { selected: true });
    expect(today).toHaveAttribute('aria-current', 'date');
    expect(today).toHaveAccessibleName(/^Wednesday 23 September, .+, today/);
    const rail = within(week).getByRole('tablist');
    expect(within(rail).getAllByRole('tab')).toHaveLength(7);
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(follows(week, screen.getByRole('region', { name: 'Plan' }))).toBe(true);
    expect(screen.getByRole('link', { name: /^PDF ?: download version 1$/ })).toHaveAttribute('href', '/portal/program/document');
  });

  it('renders only the selected day', async () => {
    // arrange
    const user = userEvent.setup();
    renderProgram('published');
    const tabs = await screen.findAllByRole('tab');
    const other = tabs.find(tab => tab.getAttribute('aria-selected') === 'false' && !/, Rest/.test(tab.textContent ?? ''));
    if (!other) throw new Error('no other training day');

    // act
    await user.click(other);

    // assert
    expect(other).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(within(screen.getByRole('tabpanel')).getAllByRole('heading', { level: 3 })).toHaveLength(1);
  });

  it('tells her what changed in the new version until she dismisses it', async () => {
    // arrange
    const user = userEvent.setup();
    renderProgram('two-versions');
    const notice = await screen.findByText(/^What changed:/);

    // act
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    // assert
    expect(notice).not.toBeInTheDocument();
  });

  it('loads the block text only once the split name is opened', async () => {
    // arrange
    const user = userEvent.setup();
    renderProgram('published');
    await screen.findByRole('heading', { level: 1, name: 'Program' });
    expect(screen.queryByText(/Building your base/)).toBeNull();

    // act
    await user.click(screen.getByRole('button', { name: 'Full Body' }));

    // assert
    expect(screen.getByText(/Building your base/)).toBeInTheDocument();
  });

  it('shows the last week of the plan, without a today, once the plan has ended', async () => {
    // arrange
    const { rerender } = renderProgram('two-versions');
    await screen.findByRole('heading', { level: 1, name: 'Program' });

    // act
    vi.setSystemTime(AFTER_THE_PLAN);
    rerender();

    // assert
    const week = screen.getByRole('region', { name: /^Week 11 of 11/ });
    expect(within(week).getByText(/^Ended \d+ \w+$/)).toBeInTheDocument();
    expect(within(week).getAllByRole('tab').some(tab => tab.hasAttribute('aria-current'))).toBe(false);
    expect(screen.getByRole('tabpanel')).toBeInTheDocument();
  });

  it('shows the empty state before version 1', async () => {
    // arrange
    renderProgram('none');

    // act
    const title = await screen.findByText('Your program is on its way');

    // assert
    expect(title).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Program' })).toBeInTheDocument();
    expect(screen.getByText("Head to your plan whenever you're ready.")).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('lists her published versions with their PDFs and leaves the coach’s draft out', async () => {
    // arrange
    renderProgram('two-versions');

    // act
    const versions = within(await screen.findByRole('region', { name: 'Versions' })).getAllByRole('listitem');

    // assert
    expect(versions).toHaveLength(2);
    expect(versions[0]).toHaveTextContent(/^Version 2/);
    expect(screen.queryByText('Published')).not.toBeInTheDocument();
    expect(screen.queryByText('Superseded')).not.toBeInTheDocument();
    expect(within(versions[1]).getByRole('link', { name: /^Download PDF ?, version 1$/ })).toHaveAttribute('href', '/portal/program/document/1');
    expect(screen.queryByText('Draft')).not.toBeInTheDocument();
  });

  it('says the program could not be loaded and loads it again on Try again', async () => {
    // arrange
    const user = userEvent.setup();
    renderProgram('published', '&pload=failed');
    await screen.findByText("The program couldn't be loaded");

    // act
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // assert
    expect(screen.getByRole('region', { name: /^Week 1 of 11/ })).toBeInTheDocument();
  });
});

describe('her Program page while her program is on its way', () => {
  it.each([
    ['submitted', 'Eli has your answers and will start on them soon.'],
    ['reviewing', "You'll see the next step here as soon as she has looked through your answers."],
    ['approved', 'Eli is putting your program together.'],
  ])('says where her program stands while her answers are %s', async (stage, line) => {
    // arrange and act
    renderAt(`?session=client&pseed=none&jstage=${stage}&jstart=immediate`);

    // assert
    expect(await screen.findByText('Your program is on its way')).toBeInTheDocument();
    expect(screen.getByText(line)).toHaveAttribute('data-parity', 'awaited-line');
    expect(screen.queryByRole('link', { name: 'Go to your dashboard' })).not.toBeInTheDocument();
  });

  it.each(['immediate', 'waiting'])('tells her Eli needs more details and leads her to her dashboard (%s start)', async startPath => {
    // arrange and act
    renderAt(`?session=client&pseed=none&jstage=needs-details&jstart=${startPath}`);

    // assert
    expect(await screen.findByText('Eli needs a few more details from you before she builds it. Your dashboard has what she asked.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to your dashboard' })).toHaveAttribute('href', '/portal');
    expect(screen.queryByText(/14-day right of withdrawal/)).not.toBeInTheDocument();
  });

  it.each(['submitted', 'reviewing', 'approved'])('gives the date Eli starts while she waits out her 14 days (%s)', async stage => {
    // arrange
    renderAt(`?session=client&pseed=none&jstage=${stage}&jstart=waiting`);
    const { subscription } = hooks.journeys.demoJourney;
    const workStart = subscription && workStartDate(subscription);
    if (!workStart) throw new Error('no work start date');
    expect(hooks.journeys.demoJourney.stage).toBe(stage);

    // act
    const line = await screen.findByText(`Eli starts working on your program on ${formatJourneyDate(workStart)}, once your 14-day right of withdrawal has passed.`);

    // assert
    expect(line).toHaveAttribute('data-parity', 'awaited-line');
    expect(screen.queryByRole('link', { name: 'Go to your dashboard' })).not.toBeInTheDocument();
  });
});

describe('her Program page as the week-reading story ships it', () => {
  it('shows her page without the PDF, the versions or the what-changed notice', async () => {
    // arrange and act
    renderAt('?session=client&pseed=two-versions&jstage=approved&pscope=week-reading');

    // assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Program' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /^Week 1 of 11/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /PDF/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/what changed/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /versions/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /versions/i })).not.toBeInTheDocument();
  });

  it('shows the published reading seed as version 1', async () => {
    // arrange and act
    renderAt('?session=client&pseed=published-reading&jstage=approved&pscope=week-reading');

    // assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Program' })).toBeInTheDocument();
    expect(hooks.journeys.demoJourney.stage).toBe('program-ready');
    expect(screen.getByRole('region', { name: /^Week 1 of 11/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /PDF/ })).not.toBeInTheDocument();
  });

  it('never shows her the archived mark', async () => {
    // arrange
    const user = userEvent.setup();
    renderAt('?session=coach&pseed=published-reading&pscope=week-reading');
    await screen.findByRole('heading', { level: 1, name: 'Program' });
    archiveInLibrary('Barbell Back Squat');
    archiveInLibrary('Walking Lunges');
    act(() => {
      hooks.app.setAppState({ session: 'client' });
    });
    await user.click(screen.getByRole('tab', { name: /^Monday/ }));
    await user.click(screen.getByRole('button', { name: '2 swaps for Bulgarian Split Squat' }));
    const squat = screen.getByRole('button', { name: 'Barbell Back Squat' });
    const lunges = within(screen.getByRole('list', { name: 'Swaps for Bulgarian Split Squat' })).getByRole('button', { name: /^Walking Lunges/ });

    // act
    await user.click(squat);
    const detail = screen.getByRole('dialog', { name: 'Barbell Back Squat' });
    const squatTitle = within(detail).getByRole('heading', { level: 2, name: 'Barbell Back Squat' });
    const squatDetailText = detail.textContent;
    await user.keyboard('{Escape}');
    await user.click(lunges);
    const lungesDetail = screen.getByRole('dialog', { name: 'Walking Lunges' });

    // assert
    expect(squatTitle).not.toHaveAttribute('aria-describedby');
    expect(squatDetailText).not.toMatch(/archived/i);
    expect(within(lungesDetail).getByRole('heading', { level: 2, name: 'Walking Lunges' })).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/archived/i)).not.toBeInTheDocument();
    expect(squat).not.toHaveAccessibleDescription(/archived/i);
    expect(lunges).not.toHaveAccessibleName(/archived/i);
  });
});

describe('her Program page as the new-version story ships it', () => {
  it('lists her published versions last on the page with number and date only, without the PDF or the what-changed notice', async () => {
    // act
    renderAt('?session=client&pseed=two-versions&jstage=program-ready&pscope=new-version');

    // assert
    const region = await screen.findByRole('region', { name: 'Versions' });
    const versions = within(region).getAllByRole('listitem');
    expect(versions.map(version => version.textContent)).toEqual([expect.stringMatching(/^Version 2\d{1,2} \w+$/), expect.stringMatching(/^Version 1\d{1,2} \w+$/)]);
    expect(within(region).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /PDF/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/^What changed:/)).not.toBeInTheDocument();
    const regions = screen.getAllByRole('region');
    expect(regions.at(-1)).toBe(region);
  });

  it('lists no versions while one version is published', async () => {
    // act
    renderAt('?session=client&pseed=published-reading&jstage=program-ready&pscope=new-version');

    // assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Program' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Versions' })).not.toBeInTheDocument();
  });
});

describe('her Program page as the document story ships it', () => {
  it('shows PDF and Download PDF and no what-changed notice in the documents scope', async () => {
    // act
    renderAt('?session=client&pseed=two-versions&jstage=program-ready&pscope=documents');

    // assert
    const region = await screen.findByRole('region', { name: 'Versions' });
    expect(within(screen.getByRole('banner')).getByRole('link', { name: /PDF/ })).toHaveAttribute('href', '/portal/program/document');
    const versions = within(region).getAllByRole('listitem');
    expect(versions).toHaveLength(2);
    for (const version of versions) expect(within(version).getByRole('link', { name: /Download PDF/ })).toBeInTheDocument();
    expect(screen.queryByText(TWO_VERSIONS_WHAT_CHANGED)).toBeNull();
    expect(screen.queryByText(/^What changed:/)).not.toBeInTheDocument();
  });
});
