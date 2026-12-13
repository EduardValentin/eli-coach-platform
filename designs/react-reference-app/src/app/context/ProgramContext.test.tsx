import { act, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './AppContext';
import { AssessmentCallProvider } from './AssessmentCallContext';
import { AWAITING_REVIEW_CALL_ID, ClientJourneyProvider, DEMO_JOURNEY_CALL_ID, useClientJourneys } from './ClientJourneyContext';
import { CoachingEndedRefusal, ProgramProvider, usePrograms, type ProgramContextType } from './ProgramContext';
import { TrainingProvider } from './TrainingContext';
import { currentVersion, draftOf, type ProgramContent } from '../domain/program';
import { dayOneOf } from '../domain/programCalendar';
import type { ProgramSetup } from '../domain/programOnboarding';
import { emptyRow } from '../domain/programSuggestions';
import { SAMPLE_EXERCISES } from '../services/exerciseSamples';

const SETUP: ProgramSetup = {
  goal: 'Lose fat',
  level: 'beginner',
  trainingDays: 3,
  sessionMinutes: 60,
  language: 'en',
  dailySteps: 6000,
  splitShape: 'full-body',
};

type Hooks = { programs: ProgramContextType; journeys: ReturnType<typeof useClientJourneys> };
let hooks: Hooks;

function Probe() {
  hooks = { programs: usePrograms(), journeys: useClientJourneys() };
  return null;
}

function renderPrograms(search = '') {
  window.history.replaceState(null, '', `/${search}`);
  render(
    <MemoryRouter>
      <AppProvider>
          <TrainingProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <ProgramProvider>
                  <Probe />
                </ProgramProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
          </TrainingProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

async function startDraftRefusal(): Promise<unknown> {
  let refusal: unknown = null;
  await act(async () => {
    await hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID).catch((error: unknown) => {
      refusal = error;
    });
  });
  return refusal;
}

function withExercises(content: ProgramContent): ProgramContent {
  return {
    ...content,
    plan: {
      blocks: content.plan.blocks.map(block => ({
        ...block,
        sessions: block.sessions.map(session => ({
          ...session,
          rows: [{ ...emptyRow(block.type, 'A'), exerciseId: 'e1' }],
        })),
      })),
    },
  };
}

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
  window.history.replaceState(null, '', '/');
});

describe('creating a program', () => {
  it('creates a version 1 draft from the setup', () => {
    // arrange
    renderPrograms();

    // act
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });

    // assert
    const program = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID);
    expect(program).toMatchObject({
      goal: 'Lose fat',
      level: 'beginner',
      language: 'en',
    });
    expect(program?.versions).toHaveLength(1);
    expect(program?.versions[0]).toMatchObject({ number: 1, state: 'draft', publishedAt: null, whatChanged: '' });
    expect(program?.versions[0].content.plan.blocks.length).toBeGreaterThan(0);
  });

  it('names her alphabetically first walking or cycling exercise on the suggested cardio days, not the first in her library', () => {
    // arrange
    renderPrograms();
    const nameOf = (exerciseId: string) => SAMPLE_EXERCISES.find(exercise => exercise.id === exerciseId)?.name;

    // act
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });

    // assert
    const blocks = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)?.versions[0].content.plan.blocks ?? [];
    const steadyNames = blocks
      .flatMap(block => block.cardioSessions)
      .flatMap(cardio => cardio.segments)
      .flatMap(segment => (segment.kind === 'steady' ? [nameOf(segment.exerciseId)] : []));
    expect(new Set(steadyNames)).toEqual(new Set(['Bike Intervals']));
  });
});

describe('publishing', () => {
  it('publishes version 1 and marks the journey program-ready', () => {
    // arrange
    renderPrograms();
    const now = new Date();
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });
    act(() => {
      hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, withExercises);
    });

    // act
    let outcome: ReturnType<ProgramContextType['publishDraft']> | undefined;
    act(() => {
      outcome = hooks.programs.publishDraft(DEMO_JOURNEY_CALL_ID, now);
    });

    // assert
    expect(outcome?.status).toBe('published');
    expect(currentVersion(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)).toMatchObject({
      number: 1,
      publishedAt: now,
    });
    expect(hooks.journeys.demoJourney.stage).toBe('program-ready');
    expect(hooks.journeys.demoJourney.programReadyAt).toEqual(now);
  });

  it('refuses to publish while blocked', () => {
    // arrange
    renderPrograms();
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });

    // act
    let outcome: ReturnType<ProgramContextType['publishDraft']> | undefined;
    act(() => {
      outcome = hooks.programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    expect(outcome?.status).toBe('blocked');
    expect(outcome?.status === 'blocked' && outcome.problems.map(problem => problem.code)).toContain('missing-sessions');
    expect(draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)).toBeDefined();
    expect(hooks.journeys.demoJourney.stage).toBe('approved');
  });

  it('refuses to publish once her coaching has ended and changes nothing', () => {
    // arrange
    renderPrograms('?jstage=approved&jsub=ended');
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });
    act(() => {
      hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, withExercises);
    });
    const before = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID);

    // act
    let outcome: ReturnType<ProgramContextType['publishDraft']> | undefined;
    act(() => {
      outcome = hooks.programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    expect(outcome?.status).toBe('coaching-ended');
    expect(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)).toEqual(before);
    expect(hooks.journeys.demoJourney.stage).toBe('approved');
    expect(hooks.journeys.demoJourney.programReadyAt).toBeNull();
  });

  it('supersedes the previous version when a later version is published', async () => {
    // arrange
    renderPrograms('?pseed=published');
    await act(() => hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID));
    act(() => {
      hooks.programs.updateDraftVersion(DEMO_JOURNEY_CALL_ID, version => ({ ...version, whatChanged: 'Raised the steps' }));
    });

    // act
    act(() => {
      hooks.programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
    });

    // assert
    const states = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)?.versions.map(version => version.state);
    expect(states).toEqual(['superseded', 'published']);
  });
});

describe('drafts', () => {
  it('starts a draft that copies the current version value for value, keeping every id and origin and sharing nothing', async () => {
    // arrange
    renderPrograms('?pseed=published');
    const published = currentVersion(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)!;

    // act
    await act(() => hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID));

    // assert
    const draft = draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)!;
    const [block] = published.content.plan.blocks;
    const [copy] = draft.content.plan.blocks;
    expect(draft).toMatchObject({ number: 2, state: 'draft', whatChanged: '' });
    expect(draft.content).toEqual(published.content);
    expect([copy.id, copy.originId]).toEqual([block.id, block.originId]);
    expect(copy.sessions.map(session => [session.id, session.originId, session.rows.map(row => row.id)])).toEqual(
      block.sessions.map(session => [session.id, session.originId, session.rows.map(row => row.id)]),
    );
    expect(copy.cardioSessions.map(cardio => [cardio.id, cardio.segments.map(segment => segment.id)])).toEqual(
      block.cardioSessions.map(cardio => [cardio.id, cardio.segments.map(segment => segment.id)]),
    );
    expect(copy).not.toBe(block);
    expect(copy.sessions[0]).not.toBe(block.sessions[0]);
  });

  it('starts no second draft while a draft exists', async () => {
    // arrange
    renderPrograms('?pseed=versions-and-draft');

    // act
    await act(() => hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID));

    // assert
    expect(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)?.versions).toHaveLength(3);
  });

  it('answers a started draft only after the program-write latency, numbered one above the published version, each block keeping its origin', async () => {
    // arrange
    renderPrograms('?pseed=published-reading');
    const published = currentVersion(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)!;

    // act
    let started: Promise<void> = Promise.resolve();
    act(() => {
      started = hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID);
    });
    const beforeAnswer = draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!);
    await act(() => started);

    // assert
    expect(beforeAnswer).toBeUndefined();
    const draft = draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)!;
    expect(draft.number).toBe(published.number + 1);
    expect(draft.content.plan.blocks.map(block => block.originId)).toEqual(published.content.plan.blocks.map(block => block.originId));
  });

  it('refuses to start a draft when the program write fails, and starts none', async () => {
    // arrange
    renderPrograms('?pseed=published-reading&pwrite=fails');

    // act
    const refusal = await startDraftRefusal();

    // assert
    expect(refusal).toBeInstanceOf(Error);
    expect(draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)).toBeUndefined();
  });

  it('refuses to start a draft once her coaching has ended, and starts none', async () => {
    // arrange
    renderPrograms('?pseed=published-reading&jstage=program-ready&jsub=ended');

    // act
    const refusal = await startDraftRefusal();

    // assert
    expect(refusal).toBeInstanceOf(CoachingEndedRefusal);
    expect(draftOf(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!)).toBeUndefined();
  });

  it('discards the draft and keeps the published version', () => {
    // arrange
    renderPrograms('?pseed=two-versions');

    // act
    act(() => {
      hooks.programs.discardDraft(DEMO_JOURNEY_CALL_ID);
    });

    // assert
    const program = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!;
    expect(draftOf(program)).toBeUndefined();
    expect(currentVersion(program)?.number).toBe(2);
  });

  it('discards the whole program when the draft is version 1', () => {
    // arrange
    renderPrograms('?pseed=draft');

    // act
    act(() => {
      hooks.programs.discardDraft(DEMO_JOURNEY_CALL_ID);
    });

    // assert
    expect(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)).toBeUndefined();
  });

  it('edits the draft content, the what-changed text and the setup', () => {
    // arrange
    renderPrograms('?pseed=draft');

    // act
    act(() => {
      hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, content => ({
        ...content,
        header: { ...content.header, title: 'Spring plan' },
      }));
      hooks.programs.updateDraftVersion(DEMO_JOURNEY_CALL_ID, version => ({ ...version, whatChanged: 'Because' }));
      hooks.programs.updateSetup(DEMO_JOURNEY_CALL_ID, { level: 'intermediate' });
    });

    // assert
    const program = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!;
    expect(draftOf(program)).toMatchObject({ whatChanged: 'Because', content: { header: { title: 'Spring plan' } } });
    expect(program.level).toBe('intermediate');
  });
});

describe('seeds', () => {
  it('has no program without a seed', () => {
    // arrange
    // act
    renderPrograms();

    // assert
    expect(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)).toBeUndefined();
  });

  it('seeds two versions and a draft with ?pseed=two-versions', () => {
    // arrange
    // act
    renderPrograms('?pseed=two-versions');

    // assert
    const program = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID);
    expect(program?.versions.map(version => [version.number, version.state])).toEqual([
      [1, 'superseded'],
      [2, 'published'],
      [3, 'draft'],
    ]);
    expect(currentVersion(hooks.programs.programFor(AWAITING_REVIEW_CALL_ID)!)?.number).toBe(1);
    expect(hooks.journeys.demoJourney.stage).toBe('program-ready');
  });

  it('dates the published version at the day the journey became program-ready', () => {
    // arrange
    // act
    renderPrograms('?pseed=published');

    // assert
    const published = currentVersion(hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)!);
    expect(published?.publishedAt).toEqual(dayOneOf(hooks.journeys.demoJourney));
  });
});

describe('exercise consumers', () => {
  it('lists one consumer per program with the exercises of every version', () => {
    // arrange
    renderPrograms('?pseed=two-versions');
    act(() => {
      hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, content => ({
        ...content,
        plan: {
          blocks: content.plan.blocks.map((block, index) =>
            index > 0
              ? block
              : {
                  ...block,
                  sessions: block.sessions.map(session => ({
                    ...session,
                    warmUp: { items: [{ id: 'w', exerciseId: 'e17', sets: 1, seconds: 45 }] },
                  })),
                },
          ),
        },
      }));
    });

    // act
    const consumers = hooks.programs.exerciseConsumers();

    // assert
    expect(consumers).toHaveLength(2);
    expect(consumers.some(consumer => consumer.exerciseIds.includes('e17'))).toBe(true);
    expect(consumers.every(consumer => !consumer.exerciseIds.includes(''))).toBe(true);
  });

  it('counts the exercises of cardio segments and rounds', async () => {
    // arrange
    renderPrograms('?pseed=published');
    await act(() => hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID));
    act(() => {
      hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, content => ({
        ...content,
        plan: {
          blocks: content.plan.blocks.map((block, index) =>
            index > 0
              ? block
              : {
                  ...block,
                  cardioSessions: [
                    {
                      id: 'cardio',
                      originId: 'cardio',
                      name: 'Intervals',
                      segments: [
                        { id: 'steady', kind: 'steady', exerciseId: 'steady-bike', minutes: 10, intensity: 'easy' },
                        {
                          id: 'rounds',
                          kind: 'rounds',
                          items: [{ id: 'item', exerciseId: 'rounds-burpee', reps: 10 }],
                          easySeconds: 0,
                          restBetweenRoundsSeconds: 60,
                          rounds: 3,
                          intensity: 'hard',
                        },
                      ],
                    },
                  ],
                },
          ),
        },
      }));
    });

    // act
    const [consumer] = hooks.programs.exerciseConsumers();

    // assert
    expect(hooks.programs.exerciseConsumers()).toHaveLength(1);
    expect(consumer.exerciseIds).toEqual(expect.arrayContaining(['steady-bike', 'rounds-burpee']));
  });
});

describe('dayOneOf', () => {
  it('is the moment the journey became program-ready', () => {
    // arrange
    renderPrograms('?pseed=published');

    // act
    const dayOne = dayOneOf(hooks.journeys.demoJourney);

    // assert
    expect(dayOne).toBe(hooks.journeys.demoJourney.programReadyAt);
    expect(dayOneOf(null)).toBeNull();
  });
});
