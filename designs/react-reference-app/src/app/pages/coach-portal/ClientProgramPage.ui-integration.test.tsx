import { act, render, screen, within } from '@testing-library/react';
import { addMonths } from 'date-fns';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ClientProgramPage } from './ClientProgramPage';
import { AppProvider } from '../../context/AppContext';
import { AssessmentCallProvider } from '../../context/AssessmentCallContext';
import { ClientJourneyProvider, DEMO_JOURNEY_CALL_ID } from '../../context/ClientJourneyContext';
import { ProgramProvider, usePrograms, type ProgramContextType } from '../../context/ProgramContext';
import type { ProgramContent, Session } from '../../domain/program';
import { TrainingProvider, useTraining } from '../../context/TrainingContext';
import { TWO_VERSIONS_WHAT_CHANGED } from '../../services/programSamples';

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

let programs: ProgramContextType;

function ProgramsProbe() {
  programs = usePrograms();
  return null;
}

let training: ReturnType<typeof useTraining>;

function TrainingProbe() {
  training = useTraining();
  return null;
}

function withoutExercisesInSecondBlock(content: ProgramContent): ProgramContent {
  const [first, second, ...rest] = content.plan.blocks;
  const emptied = { ...second, sessions: second.sessions.map(session => ({ ...session, rows: [] })) };
  return { ...content, plan: { blocks: [first, emptied, ...rest] } };
}

function renderPage(clientId: string, query: string) {
  const url = `/coach/clients/${clientId}/program?session=coach${query}`;
  window.history.replaceState(null, '', url);
  render(
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <TrainingProvider>
          <AssessmentCallProvider>
            <ClientJourneyProvider>
              <ProgramProvider>
                <ProgramsProbe />
                <TrainingProbe />
                <Routes>
                  <Route path="/coach/clients/:id/program" element={<ClientProgramPage />} />
                  <Route path="/coach/clients/:id/program/draft" element={<p>builder</p>} />
                </Routes>
              </ProgramProvider>
            </ClientJourneyProvider>
          </AssessmentCallProvider>
        </TrainingProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

function follows(earlier: HTMLElement, later: HTMLElement): boolean {
  return Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('ClientProgramPage', () => {
  it('heads the page with the way back to her record and the published version, without repeating her name', () => {
    // arrange
    const query = '&pseed=two-versions';

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Program$/);
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toHaveAttribute('href', '/coach/clients/c1');
    expect(screen.getByText(/^Version 2 · published \d+ \w+$/)).toBeInTheDocument();
    expect(screen.getAllByText('Jane Doe')).toHaveLength(1);
  });

  it('opens the current document and continues the draft from the header', () => {
    // arrange
    const query = '&pseed=two-versions';

    // act
    renderPage('c1', query);

    // assert
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Open document' })).toHaveAttribute('href', '/coach/clients/c1/program/document/2');
    expect(within(header).getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
  });

  it('puts the plan, with the plan week, the next check-in form and the weeks of each block, before the week', () => {
    // arrange
    const query = '&pseed=two-versions';

    // act
    renderPage('c1', query);

    // assert
    const plan = screen.getByRole('region', { name: 'Plan' });
    const week = screen.getByRole('region', { name: /^Week 1 of 11/ });
    expect(follows(plan, week)).toBe(true);
    expect(within(plan).getAllByRole('term').map(term => term.textContent)).toEqual(['Focus', 'Personal note', 'Plan', 'Next check-in form']);
    expect(within(plan).getByText('Week 1 of 11')).toBeInTheDocument();
    expect(within(plan).getByRole('button', { name: /^Show in the week card: Week 1 of 11, .+, this week$/ })).toHaveAttribute('aria-current', 'true');
  });

  it('opens the week named in the address', () => {
    // arrange
    const query = '&pseed=two-versions&week=5';

    // act
    renderPage('c1', query);

    // assert
    const week = screen.getByRole('region', { name: /^Week 5 of 11/ });
    expect(week).toHaveTextContent('Hypertrophy block, week 1 of 6');
    expect(within(week).getByRole('button', { name: 'This week' })).toBeInTheDocument();
  });

  it('offers the exercise library from the detail of an exercise', async () => {
    // arrange
    const user = userEvent.setup();
    renderPage('c1', '&pseed=two-versions');
    const [name] = within(screen.getByRole('tabpanel')).getAllByRole('button', { description: /^cues/ });

    // act
    await user.click(name);

    // assert
    const detail = screen.getByRole('dialog');
    expect(within(detail).getByRole('link', { name: 'Edit in exercise library' }).getAttribute('href')).toMatch(/^\/coach\/training\/exercises\/.+/);
  });

  it('lists every version with its state, what changed and the action the coach can take on it', () => {
    // arrange
    const query = '&pseed=two-versions';

    // act
    renderPage('c1', query);

    // assert
    const versions = within(screen.getByRole('region', { name: 'Versions' })).getAllByRole('listitem');
    expect(versions).toHaveLength(3);
    expect(within(versions[0]).getByText('Draft')).toBeInTheDocument();
    expect(within(versions[0]).getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(within(versions[1]).getByText('Published')).toBeInTheDocument();
    expect(within(versions[1]).getByText(/^Added a second lower day/)).toBeInTheDocument();
    expect(within(versions[1]).getByRole('link', { name: /^Open document ?, version 2$/ })).toHaveAttribute('href', '/coach/clients/c1/program/document/2');
    expect(within(versions[2]).getByText('Superseded')).toBeInTheDocument();
  });

  it('keeps the shape of the program while it loads', () => {
    // arrange
    const query = '&pseed=two-versions&pload=loading';

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByRole('region', { name: 'Loading program' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading program');
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toBeInTheDocument();
  });

  it('says the program could not be loaded and loads it again on Try again', async () => {
    // arrange
    const user = userEvent.setup();
    renderPage('c1', '&pseed=two-versions&pload=failed');
    expect(screen.getByText("The program couldn't be loaded")).toBeInTheDocument();

    // act
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // assert
    expect(screen.getByRole('region', { name: /^Week 1 of 11/ })).toBeInTheDocument();
  });

  it('points to the draft while no version is published', () => {
    // arrange
    const query = '&pseed=draft';

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByText('No published version yet')).toBeInTheDocument();
    expect(screen.getByText('Version 1 is a draft. Jane sees her program once you publish it.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('says his coaching has ended while no version is published', () => {
    // arrange
    const query = '&pseed=draft&jsub=ended&jgender=male';

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByText('No published version yet')).toBeInTheDocument();
    expect(screen.getByText('Version 1 is a draft. His coaching has ended.')).toBeInTheDocument();
    expect(screen.queryByText(/once you publish it/)).not.toBeInTheDocument();
  });

  it('asks for an unwritten block to be published before it starts while she has access', () => {
    // arrange
    renderPage('c1', '&pseed=draft&jstage=approved&jsub=cancelled&week=5');

    // act
    act(() => programs.updateDraft(DEMO_JOURNEY_CALL_ID, withoutExercisesInSecondBlock));
    act(() => {
      programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    expect(screen.getByText(/^Hypertrophy has no sessions\. It must be published before it starts on \d{1,2} [A-Z][a-z]+\.$/)).toBeInTheDocument();
  });

  it('drops the publish deadline of an unwritten block once her coaching has ended', async () => {
    // arrange
    vi.useFakeTimers({ toFake: ['Date'] });
    renderPage('c1', '&pseed=draft&jstage=approved&jsub=cancelled&week=5');
    act(() => programs.updateDraft(DEMO_JOURNEY_CALL_ID, withoutExercisesInSecondBlock));
    act(() => {
      programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });
    vi.setSystemTime(addMonths(new Date(), 7));
    const user = userEvent.setup();

    // act
    await user.click(screen.getByRole('button', { name: 'Next week' }));

    // assert
    expect(screen.getByRole('region', { name: /^Week 6 of 11/ })).toBeInTheDocument();
    expect(screen.getByText('Hypertrophy has no sessions.')).toBeInTheDocument();
  });

  it('says the client was not found when there is no program', () => {
    // arrange
    const query = '&pseed=none';

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByText('Client not found')).toBeInTheDocument();
  });

  it('shows the loading state, and never says the client is not found, while a known client\'s program is still being read', () => {
    // arrange
    const shown: string[] = [];
    const observer = new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => shown.push(node.textContent ?? ''))));
    observer.observe(document.body, { childList: true, subtree: true });

    // act
    renderPage('c1', '&pseed=two-versions');

    // assert
    observer.takeRecords().forEach(record => record.addedNodes.forEach(node => shown.push(node.textContent ?? '')));
    observer.disconnect();
    expect(shown.join(' ')).not.toContain('Client not found');
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toBeInTheDocument();
  });
});

describe('ClientProgramPage at the scope of publishing version 1', () => {
  const AT_SCOPE = '&pscope=version-one';

  it('heads the page with the published version and no actions, then shows only the plan and the versions', () => {
    // arrange
    const query = `&pseed=published&jstage=program-ready${AT_SCOPE}`;

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Program$/);
    expect(screen.getByText(/^Version 1 · published \d+ \w+$/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open document' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('region').map(region => region.getAttribute('aria-labelledby') && document.getElementById(region.getAttribute('aria-labelledby')!)?.textContent)).toEqual(['Plan', 'Versions']);
  });

  it('reads the week of the plan and the next check-in form over a timeline that marks the current week and is not a control', () => {
    // arrange
    const query = `&pseed=published&jstage=program-ready${AT_SCOPE}`;

    // act
    renderPage('c1', query);

    // assert
    const plan = screen.getByRole('region', { name: 'Plan' });
    expect(within(plan).getAllByRole('term').map(term => term.textContent)).toEqual(['Plan', 'Next check-in form']);
    expect(within(plan).getByText('Week 1 of 11')).toBeInTheDocument();
    expect(within(plan).queryByRole('toolbar')).not.toBeInTheDocument();
    expect(within(plan).queryByRole('button')).not.toBeInTheDocument();
    expect(within(plan).queryByRole('link')).not.toBeInTheDocument();
    expect(within(plan).getByText(/^Week 1 of 11, .+, this week$/)).toBeInTheDocument();
    expect(within(within(plan).getByRole('listitem', { current: 'step' })).getByRole('list', { name: 'Foundation weeks' })).toBeInTheDocument();
  });

  it('lists version 1 as published with its date and nothing to press', () => {
    // arrange
    const query = `&pseed=published&jstage=program-ready${AT_SCOPE}`;

    // act
    renderPage('c1', query);

    // assert
    const versions = screen.getByRole('region', { name: 'Versions' });
    const [row] = within(versions).getAllByRole('listitem');
    expect(row).toHaveTextContent(/^Version 1Published\d+ \w+$/);
    expect(within(versions).queryByRole('link')).not.toBeInTheDocument();
    expect(within(versions).queryByRole('button')).not.toBeInTheDocument();
  });

  it('reads the plan as ended with its last day and marks no week once the plan is over', () => {
    // arrange
    vi.useFakeTimers({ toFake: ['Date'] });
    renderPage('c1', `&pseed=published&jstage=program-ready${AT_SCOPE}`);
    vi.setSystemTime(addMonths(new Date(), 4));

    // act
    act(() => programs.updateSetup(DEMO_JOURNEY_CALL_ID, { level: 'advanced' }));

    // assert
    const plan = screen.getByRole('region', { name: 'Plan' });
    expect(within(plan).getAllByRole('term').map(term => term.textContent)).toEqual(['Plan']);
    expect(within(plan).getByText(/^Ended \d+ \w+$/)).toBeInTheDocument();
    expect(within(plan).queryByText(/this week/)).not.toBeInTheDocument();
    expect(within(plan).queryByRole('listitem', { current: 'step' })).not.toBeInTheDocument();
  });

  it('points to the draft before the first publication, without actions or versions', () => {
    // arrange
    const query = `&pseed=draft&jstage=approved${AT_SCOPE}`;

    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByText('No published version yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(screen.getAllByRole('link')).toEqual([screen.getByRole('link', { name: 'Back to Jane Doe' }), screen.getByRole('link', { name: 'Continue draft' })]);
    expect(screen.queryByRole('region', { name: 'Versions' })).not.toBeInTheDocument();
  });
});

describe('ClientProgramPage at the scope of reading the program week by week', () => {
  const AT_SCOPE = '&pscope=week-reading';
  const query = `&pseed=two-versions${AT_SCOPE}`;

  it('shows the week card under a timeline whose weeks are buttons that show them in the week card', () => {
    // act
    renderPage('c1', query);

    // assert
    expect(screen.getByRole('region', { name: /^Week 1 of 11/ })).toBeInTheDocument();
    const plan = screen.getByRole('region', { name: 'Plan' });
    expect(within(plan).getAllByRole('button', { name: /^Show in the week card: / }).length).toBeGreaterThan(0);
  });

  it('offers no document, no new version, no continued draft and no unfilled-block warning', () => {
    // act
    renderPage('c1', query);

    // assert
    expect(screen.queryByRole('link', { name: /^Open document/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continue draft' })).not.toBeInTheDocument();
    expect(screen.queryByText(/before it starts/)).not.toBeInTheDocument();
  });

  it('gives the unwritten-block panel no action', () => {
    // arrange
    renderPage('c1', '&pseed=draft&jstage=approved&jsub=cancelled&week=5&pscope=week-reading');
    act(() => programs.updateDraft(DEMO_JOURNEY_CALL_ID, withoutExercisesInSecondBlock));
    act(() => {
      programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    const week = screen.getByRole('region', { name: /^Week 5 of 11/ });
    expect(within(week).getByText(/^Hypertrophy has no sessions\./)).toBeInTheDocument();
    const panel = within(week).getByText("This block isn't written yet").parentElement!.parentElement!;
    expect(within(panel).queryByRole('button')).not.toBeInTheDocument();
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers the exercise library from the detail of an exercise', async () => {
    // arrange
    const user = userEvent.setup();
    renderPage('c1', query);
    const [name] = within(screen.getByRole('tabpanel')).getAllByRole('button', { description: /^cues/ });

    // act
    await user.click(name);

    // assert
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Edit in exercise library' })).toBeInTheDocument();
  });
});

describe('ClientProgramPage reading an archived exercise', () => {
  const MONDAY_SESSION_DAY = new Date(2026, 8, 21, 9);
  const SQUAT = 'e1';
  const SQUAT_SWAP = 'e26';
  const SPLIT_SQUAT_SWAP = 'e11';
  const WARM_UP = 'e17';
  const COOL_DOWN = 'e15';
  const CARDIO = 'e23';
  const RULE_WORDS = 'Add 2.5 kg once every set moves cleanly.';

  function withMondayExtras(session: Session): Session {
    const [squat, ...rows] = session.rows;
    return {
      ...session,
      coolDown: { enabled: true, items: [{ id: 'cool-down-stretch', exerciseId: COOL_DOWN, seconds: 45 }] },
      rows: [{ ...squat, tempo: '3-1-1', lastSetTechnique: 'drop-set', progression: { kind: 'custom', text: RULE_WORDS } }, ...rows],
    };
  }

  function withExtrasOnFirstSession(content: ProgramContent): ProgramContent {
    const [first, ...rest] = content.plan.blocks;
    const [session, ...sessions] = first.sessions;
    return { ...content, plan: { blocks: [{ ...first, sessions: [withMondayExtras(session), ...sessions] }, ...rest] } };
  }

  function renderPublishedReading() {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(MONDAY_SESSION_DAY);
    renderPage('c1', '&pseed=draft-reading&jstage=approved&pscope=week-reading');
    act(() => programs.updateDraft(DEMO_JOURNEY_CALL_ID, withExtrasOnFirstSession));
    act(() => {
      programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });
    return userEvent.setup();
  }

  function nameOf(exerciseId: string): string {
    return training.exercises.find(exercise => exercise.id === exerciseId)?.name ?? '';
  }

  function archive(...exerciseIds: string[]) {
    act(() => exerciseIds.forEach(id => training.archiveExercise(id)));
  }

  function restore(...exerciseIds: string[]) {
    act(() => {
      exerciseIds.forEach(id => training.restoreExercise(id));
    });
  }

  function day(): HTMLElement {
    return screen.getByRole('tabpanel');
  }

  function nameButton(exerciseId: string): HTMLElement {
    return within(day()).getByRole('button', { name: nameOf(exerciseId) });
  }

  function exerciseOf(exerciseId: string): HTMLElement {
    return nameButton(exerciseId).closest('article') as HTMLElement;
  }

  function readingOf(exerciseId: string): string[] {
    const article = exerciseOf(exerciseId);
    return [
      ...within(article).getAllByRole('row').map(row => row.textContent ?? ''),
      ...within(article).getAllByRole('term').map(term => `${term.textContent} ${term.nextElementSibling?.textContent}`),
    ];
  }

  async function detailTextOf(user: ReturnType<typeof userEvent.setup>, exerciseId: string): Promise<string> {
    await user.click(nameButton(exerciseId));
    const text = screen.getByRole('dialog').textContent ?? '';
    await user.keyboard('{Escape}');
    return text;
  }

  it("reads an archived exercise's name as a button marked archived, with its sets, rest, tempo, technique and rule as before", () => {
    // arrange
    renderPublishedReading();
    const before = readingOf(SQUAT);

    // act
    archive(SQUAT);

    // assert
    expect(nameButton(SQUAT)).toHaveAccessibleDescription(/^archived/);
    const article = exerciseOf(SQUAT);
    expect(within(article).getByText('archived')).toBeInTheDocument();
    expect(readingOf(SQUAT)).toEqual(before);
    expect(before.join(' ')).toMatch(/Tempo 3-1-1/);
    expect(before.join(' ')).toMatch(/Last set Drop set/);
    expect(within(article).getByText(RULE_WORDS)).toBeInTheDocument();
  });

  it('opens the full detail of an archived exercise, marked archived, without the library link, and returns focus on Escape', async () => {
    // arrange
    const user = renderPublishedReading();
    archive(SQUAT);
    const name = nameOf(SQUAT);

    // act
    await user.click(nameButton(SQUAT));

    // assert
    const detail = screen.getByRole('dialog', { name });
    const title = within(detail).getByRole('heading', { level: 2, name });
    expect(title).toHaveFocus();
    expect(title).toHaveAccessibleDescription('archived');
    expect(within(detail).getByText('archived')).toBeInTheDocument();
    ['Targets', 'Cues', 'Muscles worked', 'Swaps', 'How to progress'].forEach(section => expect(within(detail).getByRole('heading', { name: section })).toBeInTheDocument());
    expect(within(detail).getByText(RULE_WORDS)).toBeInTheDocument();
    expect(within(within(detail).getByRole('list', { name: `Swaps for ${name}` })).getAllByRole('button')).toHaveLength(2);
    expect(within(detail).queryByRole('link', { name: 'Edit in exercise library' })).not.toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: /restore/i })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(nameButton(SQUAT)).toHaveFocus();
  });

  it('counts and lists an archived substitution with its badge and opens its own detail without the library link', async () => {
    // arrange
    const user = renderPublishedReading();
    archive(SPLIT_SQUAT_SWAP);
    const rowName = nameOf('e3');
    const swapName = nameOf(SPLIT_SQUAT_SWAP);

    // act
    await user.click(within(day()).getByRole('button', { name: `2 swaps for ${rowName}` }));

    // assert
    const swaps = within(day()).getByRole('list', { name: `Swaps for ${rowName}` });
    expect(within(swaps).getByRole('button', { name: new RegExp(`^${swapName}.*archived`) })).toBeInTheDocument();
    await user.click(nameButton('e3'));
    const detail = screen.getByRole('dialog', { name: rowName });
    await user.click(within(within(detail).getByRole('list', { name: `Swaps for ${rowName}` })).getByRole('button', { name: new RegExp(`^${swapName}.*archived`) }));
    const swapDetail = screen.getByRole('dialog', { name: swapName });
    expect(within(swapDetail).getByText(`Swap for B · ${rowName}`)).toBeInTheDocument();
    expect(within(swapDetail).getByText('archived')).toBeInTheDocument();
    expect(within(swapDetail).queryByRole('link', { name: 'Edit in exercise library' })).not.toBeInTheDocument();
    await user.click(within(swapDetail).getByRole('button', { name: `Back to ${rowName}` }));
    expect(screen.getByRole('dialog', { name: rowName })).toBeInTheDocument();
  });

  it("offers the library link on a substitution that is not archived when the row's own exercise is", async () => {
    // arrange
    const user = renderPublishedReading();
    archive(SQUAT);
    await user.click(nameButton(SQUAT));
    const swapName = nameOf(SQUAT_SWAP);

    // act
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(`^${swapName}`) }));

    // assert
    const swapDetail = screen.getByRole('dialog', { name: swapName });
    expect(within(swapDetail).queryByText('archived')).not.toBeInTheDocument();
    expect(within(swapDetail).getByRole('link', { name: 'Edit in exercise library' })).toHaveAttribute('href', `/coach/training/exercises/${SQUAT_SWAP}`);
  });

  it('opens the detail of an archived exercise in a warm-up, a cool-down and a cardio segment', async () => {
    // arrange
    const user = renderPublishedReading();
    archive(WARM_UP, COOL_DOWN, CARDIO);

    // act
    const opened: string[] = [];
    for (const [region, exerciseId] of [['Warm-up', WARM_UP], ['Cool-down', COOL_DOWN]] as const) {
      await user.click(within(within(day()).getByRole('region', { name: region })).getByRole('button', { name: nameOf(exerciseId), description: /^archived/ }));
      opened.push(within(screen.getByRole('dialog', { name: nameOf(exerciseId) })).getByText('archived').textContent ?? '');
      await user.keyboard('{Escape}');
    }
    await user.click(screen.getByRole('tab', { name: /^Tuesday 22 September/ }));
    await user.click(within(day()).getByRole('button', { name: nameOf(CARDIO), description: /^archived/ }));

    // assert
    expect(opened).toEqual(['archived', 'archived']);
    const cardio = screen.getByRole('dialog', { name: nameOf(CARDIO) });
    expect(within(cardio).getByText('archived')).toBeInTheDocument();
    expect(within(cardio).queryByRole('link', { name: 'Edit in exercise library' })).not.toBeInTheDocument();
  });

  it('reads a restored exercise and substitution exactly as before they were archived', async () => {
    // arrange
    const user = renderPublishedReading();
    const reading = readingOf(SQUAT);
    const detail = await detailTextOf(user, SQUAT);
    archive(SQUAT, SQUAT_SWAP);

    // act
    restore(SQUAT, SQUAT_SWAP);

    // assert
    expect(within(day()).queryByText('archived')).not.toBeInTheDocument();
    expect(nameButton(SQUAT)).not.toHaveAccessibleDescription(/archived/);
    expect(readingOf(SQUAT)).toEqual(reading);
    expect(await detailTextOf(user, SQUAT)).toEqual(detail);
    await user.click(nameButton(SQUAT));
    expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'Edit in exercise library' })).toBeInTheDocument();
  });

  it('still reads an exercise missing from the library as removed, not as a button', () => {
    // arrange
    renderPublishedReading();
    const name = nameOf(SQUAT);

    // act
    act(() => {
      training.deleteExercise(SQUAT);
    });

    // assert
    expect(within(day()).getByText('Exercise removed')).toBeInTheDocument();
    expect(within(day()).queryByRole('button', { name })).not.toBeInTheDocument();
  });
});

describe('ClientProgramPage as the new-version story ships it', () => {
  const AT_SCOPE = '&pscope=new-version&jstage=program-ready';

  it('heads the page with New version alone and warns about the unfilled block 14 days off', () => {
    // act
    renderPage('c1', `&pseed=published-reading&jready=two-weeks-ago${AT_SCOPE}`);

    // assert
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('button', { name: 'New version' })).toBeInTheDocument();
    expect(within(header).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Block 2 starts in 14 days, not filled')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Open document/ })).not.toBeInTheDocument();
  });

  it('shows New version as starting while the request runs, then opens the builder', async () => {
    // arrange
    const user = userEvent.setup();
    renderPage('c1', `&pseed=published-reading${AT_SCOPE}`);

    // act
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'New version' }));

    // assert
    const starting = within(screen.getByRole('banner')).getByRole('button', { name: 'Starting…' });
    expect(starting).toHaveAttribute('aria-busy', 'true');
    expect(starting).toHaveFocus();
    expect(await screen.findByText('builder', {}, SERVICE_TIMEOUT)).toBeInTheDocument();
  });

  it('gives New version back with the reason under it when the request fails', async () => {
    // arrange
    const user = userEvent.setup();
    renderPage('c1', `&pseed=published-reading&pwrite=fails${AT_SCOPE}`);

    // act
    await user.click(within(screen.getByRole('banner')).getByRole('button', { name: 'New version' }));

    // assert
    const header = screen.getByRole('banner');
    expect(await within(header).findByRole('alert', {}, SERVICE_TIMEOUT)).toHaveTextContent("The new version wasn’t started. Try again.");
    expect(within(header).getByRole('button', { name: 'New version' })).not.toHaveAttribute('aria-busy');
    expect(screen.queryByText('builder')).not.toBeInTheDocument();
  });

  it('heads the page with Continue draft while a draft exists', () => {
    // act
    renderPage('c1', `&pseed=versions-and-draft&jready=five-weeks-ago${AT_SCOPE}`);

    // assert
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(within(header).queryByRole('button', { name: 'New version' })).not.toBeInTheDocument();
  });

  it('heads the page with no action once her coaching has ended and no draft exists', () => {
    // act
    renderPage('c1', `&pseed=published-reading&jsub=ended${AT_SCOPE}`);

    // assert
    const header = screen.getByRole('banner');
    expect(within(header).queryByRole('button')).not.toBeInTheDocument();
    expect(within(header).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/not filled/)).not.toBeInTheDocument();
  });

  it('lists the draft with its origin and Continue draft, then the published and the superseded version with their dates and nothing to press', () => {
    // act
    renderPage('c1', `&pseed=versions-and-draft&jready=five-weeks-ago${AT_SCOPE}`);

    // assert
    const versions = within(screen.getByRole('region', { name: 'Versions' })).getAllByRole('listitem');
    expect(versions).toHaveLength(3);
    expect(versions[0]).toHaveTextContent(/^Version 3Draftfrom version 2Continue draft$/);
    expect(within(versions[0]).getByRole('link', { name: 'Continue draft' })).toHaveAttribute('href', '/coach/clients/c1/program/draft');
    expect(versions[1]).toHaveTextContent(/^Version 2Published\d{1,2} \w+$/);
    expect(versions[2]).toHaveTextContent(/^Version 1Superseded\d{1,2} \w+$/);
    expect(within(versions[1]).queryByRole('link')).not.toBeInTheDocument();
    expect(within(versions[2]).queryByRole('link')).not.toBeInTheDocument();
  });

  it('leaves the change note out of the versions list', () => {
    // act
    renderPage('c1', `&pseed=two-versions${AT_SCOPE}`);

    // assert
    expect(screen.queryByText(/^Added a second lower day/)).not.toBeInTheDocument();
  });

  it('offers New version in the panel of a week whose block is not written yet', () => {
    // arrange
    renderPage('c1', '&pseed=draft&jstage=approved&jsub=cancelled&week=5&pscope=new-version');
    act(() => programs.updateDraft(DEMO_JOURNEY_CALL_ID, withoutExercisesInSecondBlock));
    act(() => {
      programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    const week = screen.getByRole('region', { name: /^Week 5 of 11/ });
    const panel = within(week).getByText("This block isn't written yet").parentElement!.parentElement!;
    expect(within(panel).getByRole('button', { name: 'New version' })).toBeInTheDocument();
  });
});

describe('ClientProgramPage as the document story ships it', () => {
  it('shows Open document on the header and on every published or superseded row, and no change note, in the documents scope', () => {
    // act
    renderPage('c1', '&pseed=two-versions&pscope=documents');

    // assert
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: /Open document/ })).toBeInTheDocument();
    const versions = within(screen.getByRole('region', { name: 'Versions' })).getAllByRole('listitem');
    expect(within(versions[0]).queryByRole('link', { name: /Open document/ })).not.toBeInTheDocument();
    expect(within(versions[1]).getByRole('link', { name: /Open document/ })).toBeInTheDocument();
    expect(within(versions[2]).getByRole('link', { name: /Open document/ })).toBeInTheDocument();
    expect(screen.queryByText(TWO_VERSIONS_WHAT_CHANGED)).toBeNull();
  });
});
