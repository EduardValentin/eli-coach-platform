import { screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { stubIntersectionObserver } from '../../test/stubIntersectionObserver';
import { Nutrition } from './Nutrition';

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
});
