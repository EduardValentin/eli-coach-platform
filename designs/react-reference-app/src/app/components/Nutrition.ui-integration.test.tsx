import { screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { stubIntersectionObserver } from '../../test/stubIntersectionObserver';
import { Nutrition } from './Nutrition';

const motionPreference = vi.hoisted(() => ({ reduced: false }));

vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => motionPreference.reduced,
}));

const LEAD_INS = [
  'Simple, flexible meals.',
  'Easy recipes.',
  'Calories and macros made for you.',
  'More than a plan.',
  'A plan that adapts.',
];

function renderNutrition() {
  return renderPortalRoute('/', <Route path="/" element={<Nutrition />} />);
}

describe('Nutrition', () => {
  stubIntersectionObserver();

  beforeEach(() => {
    motionPreference.reduced = false;
  });

  it('is a region labelled by its heading, with "What you get" below it', () => {
    renderNutrition();

    const section = screen.getByRole('region', { name: 'Eating in tune with your body.' });

    expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Eating in tune with your body.',
    );
    expect(within(section).getByRole('heading', { level: 3, name: 'What you get' })).toBeInTheDocument();
  });

  it('lists five items, each starting with its lead-in sentence in bold', () => {
    renderNutrition();

    const items = within(screen.getByRole('list')).getAllByRole('listitem');

    expect(items.map((item) => item.querySelector('strong')?.textContent)).toEqual(LEAD_INS);
    expect(items[1]).toHaveTextContent(
      'Easy recipes.Clear portions and steps, no complicated ingredients.',
    );
  });

  it('shows the plate illustration without exposing it to assistive technology', () => {
    // arrange
    // act
    const { container } = renderNutrition();

    // assert
    const plate = container.querySelector('[data-parity="nutrition-plate"]');
    expect(plate).toHaveAttribute('aria-hidden', 'true');
    expect(plate?.textContent).toBe('');
    expect(screen.queryAllByRole('img', { hidden: true })).toHaveLength(0);
  });

  it('draws the three rim arcs in only once the section is revealed', () => {
    // arrange
    // act
    const { container } = renderNutrition();

    // assert
    const arcs = container.querySelectorAll<SVGElement>('[data-parity^="nutrition-plate-arc-"]');
    expect(arcs).toHaveLength(3);
    arcs.forEach((arc) => expect(arc.style.strokeDasharray).toMatch(/^0(px)? /));
  });

  it('shows the three rim arcs fully drawn, without animation, when motion is reduced', () => {
    // arrange
    motionPreference.reduced = true;

    // act
    const { container } = renderNutrition();

    // assert
    const arcs = Array.from(container.querySelectorAll<SVGElement>('[data-parity^="nutrition-plate-arc-"]'));
    expect(arcs.map((arc) => arc.style.strokeDasharray)).toEqual(['232 472', '267 437', '162 542']);
    arcs.forEach((arc) => expect(arc.style.transition).toBe('none'));
  });
});
