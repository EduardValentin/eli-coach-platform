import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addMonths } from 'date-fns';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ProgramBlock } from './ProgramBlock';
import { AppProvider } from '../../../context/AppContext';
import { AssessmentCallProvider } from '../../../context/AssessmentCallContext';
import { ClientJourneyProvider, useClientJourneys } from '../../../context/ClientJourneyContext';
import { ProgramProvider, usePrograms, type ProgramContextType } from '../../../context/ProgramContext';
import type { ProgramContent } from '../../../domain/program';
import { TrainingProvider } from '../../../context/TrainingContext';

const SERVICE_TIMEOUT = { timeout: 4000 };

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

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

function Location() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

let programs: ProgramContextType;
let demoCallId: string;

function DemoProgramBlock() {
  const { demoJourney } = useClientJourneys();
  programs = usePrograms();
  demoCallId = demoJourney.callId;
  return <ProgramBlock journey={demoJourney} />;
}

function editDraft(update: (content: ProgramContent) => ProgramContent) {
  act(() => programs.updateDraft(demoCallId, update));
}

function withoutExercisesInFirstSession(content: ProgramContent): ProgramContent {
  const [first, ...rest] = content.plan.blocks;
  const [session, ...sessions] = first.sessions;
  return {
    ...content,
    plan: { blocks: [{ ...first, sessions: [{ ...session, rows: [] }, ...sessions] }, ...rest] },
  };
}

function programTree(url: string) {
  return (
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
          <TrainingProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <ProgramProvider>
                  <Routes>
                    <Route path="*" element={<><DemoProgramBlock /><Location /></>} />
                  </Routes>
                </ProgramProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
          </TrainingProvider>
      </AppProvider>
    </MemoryRouter>
  );
}

function renderBlock(query: string) {
  const url = `/coach/clients/c1?session=coach${query}`;
  window.history.replaceState(null, '', url);
  render(programTree(url));
  return userEvent.setup();
}

const PLAN_DAY_ONE = new Date(2026, 11, 4, 12);

/** The reading seed published on 4 December 2026, as the coach reads it on `day`. Its Hypertrophy has an empty cardio day. */
function renderPublishedReadingOn(day: Date, query = '') {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(PLAN_DAY_ONE);
  const url = `/coach/clients/c1?session=coach&pseed=published-reading&jstage=program-ready&jready=today${query}`;
  window.history.replaceState(null, '', url);
  const { rerender } = render(programTree(url));
  vi.setSystemTime(day);
  rerender(programTree(url));
}

function programSection(): HTMLElement {
  return screen.getByRole('region', { name: 'Program' });
}

describe('ProgramBlock', () => {
  it('offers to build a program once her answers are approved', () => {
    // arrange
    const query = '&pseed=none&jstage=approved';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getByText('No program yet')).toBeInTheDocument();
    expect(within(section).getByText('Build it from her profile.')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Build program' })).toHaveAttribute(
      'href',
      '/coach/clients/c1/program/new',
    );
  });

  it.each(['invited', 'submitted', 'needs-details'])('holds the program back until her answers are approved (%s)', (stage) => {
    // arrange
    const query = `&pseed=none&jstage=${stage}`;

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getByText('No program yet')).toBeInTheDocument();
    expect(within(section).getByText('The program opens once her answers are approved.')).toBeInTheDocument();
    expect(within(section).queryByRole('link', { name: 'Build program' })).not.toBeInTheDocument();
  });

  it.each(['approved', 'submitted'])('says there is no program once her coaching has ended (%s)', (stage) => {
    // arrange
    const query = `&pseed=none&jstage=${stage}&jsub=ended`;

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getByText('No program')).toBeInTheDocument();
    expect(within(section).getByText('Her coaching has ended.')).toBeInTheDocument();
    expect(within(section).queryByText('No program yet')).not.toBeInTheDocument();
    expect(within(section).queryByRole('link')).not.toBeInTheDocument();
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
  });

  it('names his coaching as ended', () => {
    // arrange
    const query = '&pseed=none&jstage=approved&jsub=ended&jgender=male';

    // act
    renderBlock(query);

    // assert
    expect(within(programSection()).getByText('His coaching has ended.')).toBeInTheDocument();
  });

  it('still shows her draft after her coaching has ended and says it can’t be published', () => {
    // arrange
    const query = '&pseed=draft&jstage=approved&jsub=ended';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getByText('Version 1 · draft')).toBeInTheDocument();
    const blocks = within(within(section).getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
    expect(blocks.map(block => block.textContent)).toEqual([
      '1Foundation · 4 wk3 of 3 sessions',
      '2Hypertrophy · 6 wk3 of 3 sessions',
      '3Deload · 1 wk3 of 3 sessions',
    ]);
    expect(within(section).queryByText('No program')).not.toBeInTheDocument();
    expect(within(section).getByText('Her coaching has ended, so this draft can’t be published.')).toBeInTheDocument();
    expect(within(section).queryByText('Ready to publish')).not.toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Continue draft' })).toHaveAttribute(
      'href',
      '/coach/clients/c1/program/draft',
    );
  });

  it('says his unfinished draft can’t be published once his coaching has ended, in place of what is missing', () => {
    // arrange
    renderBlock('&pseed=draft&jstage=approved&jsub=ended&jgender=male');

    // act
    editDraft(withoutExercisesInFirstSession);

    // assert
    const section = programSection();
    expect(within(section).getByText('2 of 3 sessions')).toBeInTheDocument();
    expect(within(section).getByText('His coaching has ended, so this draft can’t be published.')).toBeInTheDocument();
    expect(within(section).queryByText('Still missing')).not.toBeInTheDocument();
  });

  it('lists the draft blocks and says it is ready to publish', () => {
    // arrange
    const query = '&pseed=draft&jstage=approved';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getByText('Version 1 · draft')).toBeInTheDocument();
    const blocks = within(within(section).getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
    expect(blocks.map(block => block.textContent)).toEqual([
      '1Foundation · 4 wk3 of 3 sessions',
      '2Hypertrophy · 6 wk3 of 3 sessions',
      '3Deload · 1 wk3 of 3 sessions',
    ]);
    expect(within(section).queryByRole('list', { name: 'Still missing' })).not.toBeInTheDocument();
    expect(within(section).getByText('Ready to publish')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Continue draft' })).toHaveAttribute(
      'href',
      '/coach/clients/c1/program/draft',
    );
  });

  it('counts the sessions that still have no exercises', () => {
    // arrange
    renderBlock('&pseed=draft&jstage=approved');

    // act
    editDraft(withoutExercisesInFirstSession);

    // assert
    const section = programSection();
    expect(within(section).getByText('2 of 3 sessions')).toBeInTheDocument();
    const missing = within(section).getByRole('list', { name: 'Still missing' });
    expect(within(missing).getAllByRole('listitem').map(item => item.textContent)).toEqual(['1 session without exercises']);
  });

  it('summarises the published version and where she is in the plan', () => {
    // arrange
    const query = '&pseed=published&jstage=program-ready';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    const terms = within(section).getAllByRole('term').map(term => term.textContent);
    expect(terms).toEqual(['Plan', 'Next check-in form', 'Version']);
    expect(within(section).getByText('Week 1 of 11')).toBeInTheDocument();
    expect(within(section).getByText('Version 1')).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: /^Open in the program: Week 1 of 11, .+, this week$/ })).toBeInTheDocument();
    const plan = within(section).getByRole('list', { name: 'Plan blocks' });
    expect(within(plan).getAllByRole('list', { name: / weeks$/ })).toHaveLength(3);
    expect(within(within(plan).getByRole('listitem', { current: 'step' })).getByRole('list', { name: 'Foundation weeks' })).toBeInTheDocument();
    expect(within(section).queryByRole('table')).not.toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'View program' })).toHaveAttribute(
      'href',
      '/coach/clients/c1/program',
    );
  });

  it('starts a new version and then offers to continue the draft', async () => {
    // arrange
    const user = renderBlock('&pseed=published&jstage=program-ready');

    // act
    await user.click(within(programSection()).getByRole('button', { name: 'New version' }));

    // assert
    expect(await screen.findByText('/coach/clients/c1/program/draft', {}, SERVICE_TIMEOUT)).toBeInTheDocument();
    const section = programSection();
    expect(within(section).getByRole('link', { name: 'Continue draft' })).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });

  it('moves focus to its heading when her coaching has ended by the time she starts a new version', async () => {
    // arrange
    vi.useFakeTimers({ toFake: ['Date'] });
    const user = renderBlock('&pseed=published&jstage=program-ready&jsub=cancelled');
    vi.setSystemTime(addMonths(new Date(), 7));

    // act
    await user.click(within(programSection()).getByRole('button', { name: 'New version' }));

    // assert
    const section = programSection();
    await vi.waitFor(() => expect(within(section).getByRole('heading', { name: 'Program' })).toHaveFocus(), SERVICE_TIMEOUT);
    expect(within(section).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });
});

describe('the warning about a block that starts soon and is not filled', () => {
  it('stays away until the block is 14 days off', () => {
    // act
    renderPublishedReadingOn(new Date(2026, 11, 17, 12));

    // assert
    expect(within(programSection()).queryByText(/not filled/)).not.toBeInTheDocument();
  });

  it('names the block and the days left once it is 14 days off, counting an empty cardio day as not filled', () => {
    // act
    renderPublishedReadingOn(new Date(2026, 11, 18, 12));

    // assert
    expect(within(programSection()).getByText('Block 2 starts in 14 days, not filled')).toBeInTheDocument();
  });

  it('says one day in the singular', () => {
    // act
    renderPublishedReadingOn(new Date(2026, 11, 31, 12));

    // assert
    expect(within(programSection()).getByText('Block 2 starts in 1 day, not filled')).toBeInTheDocument();
  });

  it.each([
    ['the block she is in', new Date(2027, 0, 4, 12)],
    ['an ended block', new Date(2027, 1, 12, 12)],
  ])('is not shown for %s', (_, day) => {
    // act
    renderPublishedReadingOn(day);

    // assert
    expect(within(programSection()).queryByText(/not filled/)).not.toBeInTheDocument();
  });

  it('is not shown once her coaching has ended', () => {
    // act
    renderPublishedReadingOn(new Date(2026, 11, 18, 12), '&jsub=ended');

    // assert
    expect(within(programSection()).queryByText(/not filled/)).not.toBeInTheDocument();
  });
});

describe('ProgramBlock at the scope of publishing version 1', () => {
  it('summarises the published version over a static timeline and offers only View program', () => {
    // arrange
    const query = '&pseed=published&jstage=program-ready&pscope=version-one';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    expect(within(section).getAllByRole('term').map(term => term.textContent)).toEqual(['Plan', 'Next check-in form', 'Version']);
    expect(within(section).getByText(/^published \d+ \w+$/)).toBeInTheDocument();
    expect(within(section).getByText(/^Week 1 of 11, .+, this week$/)).toBeInTheDocument();
    expect(within(section).queryByRole('toolbar')).not.toBeInTheDocument();
    expect(within(section).getAllByRole('link').map(link => link.textContent)).toEqual(['View program']);
    expect(within(section).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('ProgramBlock at the scope of reading the program week by week', () => {
  it('links each week to the program page and offers neither a new version nor a warning', () => {
    // arrange
    const query = '&pseed=published&jstage=program-ready&pscope=week-reading';

    // act
    renderBlock(query);

    // assert
    const section = programSection();
    const link = within(section).getByRole('link', { name: /^Open in the program: Week 1 of 11, .+, this week$/ });
    expect(link).toHaveAttribute('href', '/coach/clients/c1/program?week=1');
    expect(within(section).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
    expect(within(section).queryByText(/before it starts/)).not.toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'View program' })).toBeInTheDocument();
  });
});

describe('ProgramBlock as the new-version story ships it', () => {
  const AT_SCOPE = '&pscope=new-version&jstage=program-ready';

  function follows(earlier: HTMLElement, later: HTMLElement): boolean {
    return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
  }

  it('offers View program and then New version on the published card, with the unfilled-block warning and no document', () => {
    // act
    renderBlock(`&pseed=published-reading&jready=two-weeks-ago${AT_SCOPE}`);

    // assert
    const section = programSection();
    const viewProgram = within(section).getByRole('link', { name: 'View program' });
    const newVersion = within(section).getByRole('button', { name: 'New version' });
    expect(follows(viewProgram, newVersion)).toBe(true);
    expect(within(section).getByText('Block 2 starts in 14 days, not filled')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open document/ })).not.toBeInTheDocument();
  });

  it('shows the pressed button as starting, then opens the builder', async () => {
    // arrange
    const user = renderBlock(`&pseed=published-reading${AT_SCOPE}`);

    // act
    await user.click(within(programSection()).getByRole('button', { name: 'New version' }));

    // assert
    const starting = within(programSection()).getByRole('button', { name: 'Starting…' });
    expect(starting).toHaveAttribute('aria-busy', 'true');
    expect(starting).toHaveAttribute('aria-disabled', 'true');
    expect(await screen.findByText('/coach/clients/c1/program/draft', {}, SERVICE_TIMEOUT)).toBeInTheDocument();
    expect(within(programSection()).getByRole('link', { name: 'Continue draft' })).toBeInTheDocument();
  });

  it('gives the button back and says the new version was not started when the program write fails', async () => {
    // arrange
    const user = renderBlock(`&pseed=published-reading&pwrite=fails${AT_SCOPE}`);

    // act
    await user.click(within(programSection()).getByRole('button', { name: 'New version' }));

    // assert
    const section = programSection();
    expect(await within(section).findByRole('alert', {}, SERVICE_TIMEOUT)).toHaveTextContent("The new version wasn’t started. Try again.");
    expect(within(section).getByRole('button', { name: 'New version' })).not.toHaveAttribute('aria-busy');
    expect(screen.getByTestId('location')).toHaveTextContent('/coach/clients/c1');
    expect(screen.getByTestId('location')).not.toHaveTextContent('/draft');
  });

  it('offers Continue draft while a draft exists', () => {
    // act
    renderBlock(`&pseed=versions-and-draft&jready=five-weeks-ago${AT_SCOPE}`);

    // assert
    const section = programSection();
    expect(within(section).getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(within(section).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });

  it('offers neither once her coaching has ended and no draft exists', () => {
    // act
    renderBlock(`&pseed=published-reading&jsub=ended${AT_SCOPE}`);

    // assert
    const section = programSection();
    expect(within(section).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
    expect(within(section).queryByRole('link', { name: 'Continue draft' })).not.toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'View program' })).toBeInTheDocument();
  });
});
