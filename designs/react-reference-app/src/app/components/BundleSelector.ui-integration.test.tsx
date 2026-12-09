import { screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { stubIntersectionObserver } from '../../test/stubIntersectionObserver';
import { BundleSelector } from './BundleSelector';

describe('BundleSelector included benefits', () => {
  stubIntersectionObserver();

  it('lists the six benefits of every plan under their heading', () => {
    renderPortalRoute('/', <Route path="/" element={<BundleSelector mode="public" />} />);

    const heading = screen.getByRole('heading', { name: "What's included in every plan" });
    const items = within(heading.nextElementSibling as HTMLElement).getAllByRole('listitem');

    expect(items).toHaveLength(6);
    expect(items[2]).toHaveTextContent('Weekly check-ins.');
    expect(items[5]).toHaveTextContent('Access to the private community.');
  });
});
