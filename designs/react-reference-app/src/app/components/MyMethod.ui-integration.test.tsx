import { screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { stubIntersectionObserver } from '../../test/stubIntersectionObserver';
import { MyMethod } from './MyMethod';

describe('MyMethod', () => {
  stubIntersectionObserver();

  it('lists the three reasons as an ordered list numbered 1 to 3', () => {
    renderPortalRoute('/', <Route path="/" element={<MyMethod />} />);

    const items = within(screen.getByRole('list')).getAllByRole('listitem');

    expect(screen.getByRole('list').tagName).toBe('OL');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(
      '1You’ll learn how your body works, so your training makes sense.',
    );
    expect(items[2]).toHaveTextContent(
      '3You’ll get weekly support, workout reviews, and plan adjustments based on your progress, energy, and schedule.',
    );
  });
});
