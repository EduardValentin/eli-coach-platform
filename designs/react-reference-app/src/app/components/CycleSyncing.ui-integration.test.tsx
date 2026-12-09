import { act, screen } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { stubIntersectionObserver } from '../../test/stubIntersectionObserver';
import { CycleSyncing } from './CycleSyncing';

const sectionScroll = vi.hoisted(() => ({ progress: undefined as undefined | { set: (value: number) => void } }));

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  return {
    ...actual,
    useScroll: () => {
      const scrollYProgress = actual.motionValue(0);
      sectionScroll.progress = scrollYProgress;
      return { scrollX: actual.motionValue(0), scrollY: actual.motionValue(0), scrollXProgress: actual.motionValue(0), scrollYProgress };
    },
  };
});

const DAYS_IN_CYCLE = 28;
const SCROLL_FOR_OVULATORY_DAY = 18 / DAYS_IN_CYCLE;
const SCROLL_FOR_FOLLICULAR_DAY = 13 / DAYS_IN_CYCLE;

function renderCycleSyncing() {
  return renderPortalRoute('/', <Route path="/" element={<CycleSyncing />} />);
}

function scrollSectionTo(progress: number) {
  act(() => sectionScroll.progress?.set(progress));
}

describe('the cycle section', () => {
  stubIntersectionObserver();

  it('tells a client without an active cycle that the plan still adapts, with only the lead-in in bold', () => {
    // arrange
    // act
    renderCycleSyncing();

    // assert
    const line = screen.getByText('No active cycle?').closest('p');
    expect(line).toHaveTextContent(/^No active cycle\? Your plan still adapts to your body\.$/);
    expect(screen.getByText('No active cycle?')).toHaveClass('font-semibold');
    expect(line?.querySelectorAll('span')).toHaveLength(1);
  });

  it('shows the new Ovulatory training line when the wheel reaches the Ovulatory phase', () => {
    // arrange
    renderCycleSyncing();

    // act
    scrollSectionTo(SCROLL_FOR_OVULATORY_DAY);

    // assert
    expect(screen.getByRole('heading', { level: 3, name: 'Ovulatory' })).toBeInTheDocument();
    expect(screen.getByText('You can increase your weights.')).toBeInTheDocument();
    expect(screen.getByText('Fresh, fiber-rich plates.')).toBeInTheDocument();
  });

  it('shows the new Follicular training line when the wheel reaches the Follicular phase', () => {
    // arrange
    renderCycleSyncing();

    // act
    scrollSectionTo(SCROLL_FOR_FOLLICULAR_DAY);

    // assert
    expect(screen.getByRole('heading', { level: 3, name: 'Follicular' })).toBeInTheDocument();
    expect(screen.getByText('Your energy slowly comes back.')).toBeInTheDocument();
    expect(screen.getByText('Lighter, fresher meals.')).toBeInTheDocument();
  });
});
