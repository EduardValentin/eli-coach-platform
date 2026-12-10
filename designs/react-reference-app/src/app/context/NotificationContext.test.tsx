import { act, render } from '@testing-library/react';
import { differenceInCalendarDays } from 'date-fns';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './AppContext';
import { AssessmentCallProvider } from './AssessmentCallContext';
import { ClientJourneyProvider, DEMO_JOURNEY_CALL_ID } from './ClientJourneyContext';
import { NotificationProvider, useNotifications } from './NotificationContext';
import { ProgramProvider, usePrograms, type ProgramContextType } from './ProgramContext';
import { TrainingProvider } from './TrainingContext';
import { BELL_RULES } from '../domain/notifications';
import type { ProgramContent } from '../domain/program';
import type { ProgramSetup } from '../domain/programOnboarding';
import { emptyRow } from '../domain/programSuggestions';

const SETUP: ProgramSetup = {
  goal: 'Lose fat',
  level: 'beginner',
  trainingDays: 3,
  sessionMinutes: 60,
  language: 'en',
  dailySteps: 6000,
  splitShape: 'full-body',
};

type Hooks = { programs: ProgramContextType; bell: ReturnType<typeof useNotifications> };
let hooks: Hooks;

function Probe() {
  hooks = { programs: usePrograms(), bell: useNotifications() };
  return null;
}

function renderBell(search: string) {
  window.history.replaceState(null, '', `/${search}`);
  render(
    <MemoryRouter>
      <AppProvider>
        <TrainingProvider>
          <AssessmentCallProvider>
            <ClientJourneyProvider>
              <ProgramProvider>
                <NotificationProvider>
                  <Probe />
                </NotificationProvider>
              </ProgramProvider>
            </ClientJourneyProvider>
          </AssessmentCallProvider>
        </TrainingProvider>
      </AppProvider>
    </MemoryRouter>,
  );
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

function publishNext() {
  act(() => {
    hooks.programs.updateDraft(DEMO_JOURNEY_CALL_ID, withExercises);
  });
  act(() => {
    hooks.programs.publishDraft(DEMO_JOURNEY_CALL_ID, new Date());
  });
}

function publicationTitles(): string[] {
  return hooks.bell.items.filter(item => item.href === '/portal/program').map(item => item.title);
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

describe('the publication item in the bell', () => {
  it('puts one unread first-version item in the client bell when version 1 is published', () => {
    // arrange
    renderBell('?session=client');
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });

    // act
    publishNext();

    // assert
    const items = hooks.bell.items.filter(item => item.href === '/portal/program');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Your program is ready', line: 'Eli published your program.', unread: true });
  });

  it('adds a later-version item when a second version is published', () => {
    // arrange
    renderBell('?session=client');
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });
    publishNext();
    act(() => {
      hooks.programs.startDraft(DEMO_JOURNEY_CALL_ID);
    });

    // act
    publishNext();

    // assert
    expect(publicationTitles().sort()).toEqual(['Your program is ready', 'Your program was updated']);
  });

  it('keeps the item out of the coach bell', () => {
    // arrange
    renderBell('?session=coach');
    act(() => {
      hooks.programs.createProgram(DEMO_JOURNEY_CALL_ID, SETUP);
    });

    // act
    publishNext();

    // assert
    expect(publicationTitles()).toEqual([]);
  });

  it('marks the item read when it is opened', () => {
    // arrange
    renderBell('?session=client&pseed=published');
    const [item] = hooks.bell.items.filter(entry => entry.href === '/portal/program');

    // act
    act(() => {
      hooks.bell.markRead(item.id);
    });

    // assert
    expect(hooks.bell.items.find(entry => entry.id === item.id)?.unread).toBe(false);
  });

  it.each(['published', 'published-reading'])('holds the first-version item already for the %s seed, published inside the bell window', seed => {
    // arrange and act
    renderBell(`?session=client&pseed=${seed}`);

    // assert
    expect(publicationTitles()).toEqual(['Your program is ready']);
    const publishedAt = hooks.programs.programFor(DEMO_JOURNEY_CALL_ID)?.versions[0].publishedAt;
    expect(publishedAt).toBeInstanceOf(Date);
    expect(differenceInCalendarDays(new Date(), publishedAt ?? new Date(0))).toBeLessThanOrEqual(BELL_RULES.windowDays);
  });

  it('holds a first and a later item for the two-versions seed', () => {
    // arrange and act
    renderBell('?session=client&pseed=two-versions');

    // assert
    expect(publicationTitles().sort()).toEqual(['Your program is ready', 'Your program was updated']);
  });
});
