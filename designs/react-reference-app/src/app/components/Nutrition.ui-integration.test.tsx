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

function renderedPhone(container: HTMLElement) {
  return container.querySelector('[data-parity="nutrition-phone"]') as HTMLElement;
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

  it('shows the phone in place of the plate, hidden from assistive technology', () => {
    // arrange
    // act
    const { container } = renderNutrition();

    // assert
    expect(renderedPhone(container)).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('[data-parity="nutrition-plate"]')).toBeNull();
    expect(screen.queryAllByRole('img', { hidden: true })).toHaveLength(0);
    expect(screen.getAllByRole('heading')).toHaveLength(2);
  });

  it('draws no control inside the phone', () => {
    // arrange
    // act
    const { container } = renderNutrition();

    // assert
    expect(
      renderedPhone(container).querySelectorAll(
        'a, button, input, select, textarea, [tabindex], [role="button"], h1, h2, h3, h4, h5, h6, img',
      ),
    ).toHaveLength(0);
    expect(
      Array.from(
        renderedPhone(container).querySelectorAll('[data-parity^="nutrition-phone-swap-"]'),
      ).map((mark) => [mark.tagName, mark.textContent]),
    ).toEqual([
      ['SPAN', 'Swap'],
      ['SPAN', 'Swap'],
      ['SPAN', 'Swap'],
    ]);
  });

  it('shows one fixed day of the plan for the same sample client as the other phone', () => {
    // arrange
    // act
    const { container } = renderNutrition();
    const phone = renderedPhone(container);

    // assert
    expect(phone).toHaveTextContent('My nutrition');
    expect(phone).toHaveTextContent('Thursday, April 17');
    expect(
      Array.from(phone.querySelectorAll('[data-parity^="nutrition-phone-day-"]')).map(
        (cell) => cell.textContent,
      ),
    ).toEqual(['M14', 'T15', 'W16', 'T17', 'F18', 'S19', 'S20']);
    expect(phone.querySelector('[data-parity="nutrition-phone-target"]')).toHaveTextContent(
      'Daily target1,700kcal/day',
    );
    expect(
      ['protein', 'carbs', 'fat'].map(
        (id) => phone.querySelector(`[data-parity="nutrition-phone-macro-${id}"]`)?.textContent,
      ),
    ).toEqual(['Protein149 g', 'Carbs170 g', 'Fat47 g']);
    expect(
      ['breakfast', 'lunch', 'dinner'].map(
        (id) => phone.querySelector(`[data-parity="nutrition-phone-meal-${id}"]`)?.textContent,
      ),
    ).toEqual([
      'BreakfastSwapGreek yogurt bowl380 kcal · 10 min',
      'LunchSwapWarm quinoa bowl520 kcal · 20 min',
      'DinnerSwapLemon ginger salmon560 kcal · 25 min',
    ]);
    expect(phone).not.toHaveTextContent(/phase|menstrual|follicular|ovulatory|luteal/i);
  });

  it('shows the whole phone, with the section neither faded nor moved, when motion is reduced', () => {
    // arrange
    motionPreference.reduced = true;

    // act
    const { container } = renderNutrition();

    // assert
    const reveal = screen.getByRole('heading', { level: 2 }).parentElement as HTMLElement;

    expect(reveal.style.opacity).toBe('1');
    expect(reveal.style.transform).not.toMatch(/translate/);
    expect(container.querySelectorAll('[data-parity^="nutrition-phone-meal-"]')).toHaveLength(3);
  });
});
