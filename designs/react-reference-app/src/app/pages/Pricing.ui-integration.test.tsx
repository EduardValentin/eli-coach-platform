import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { StoreProvider } from '../context/StoreContext';
import { Pricing } from './Pricing';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

const WAITLIST_LABEL = 'Waitlist pricing';
const WAITLIST_CARD_SENTENCE =
  'Join the waitlist and confirm your email to hold a reduced-price spot.';
const CLOSED_CARD_SENTENCE =
  "Leave your email and you'll be the first to know when spots open.";
const JOIN_TIMEOUT = { timeout: 4000 };

function renderPricing(search: string) {
  return renderPortalRoute(
    `/pricing${search}`,
    <Route
      path="/pricing"
      element={
        <StoreProvider>
          <Pricing />
        </StoreProvider>
      }
    />,
  );
}

describe('the pricing page waitlist pill and card', () => {
  it('shows the pill and the waitlist card sentence while spots remain', () => {
    // arrange
    // act
    renderPricing('?waitlist=1&places=3');

    // assert
    expect(screen.getByText(WAITLIST_LABEL)).toBeInTheDocument();
    expect(screen.getByText(WAITLIST_CARD_SENTENCE)).toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    expect(screen.queryByText(/7 days/)).not.toBeInTheDocument();
  });

  it.each([
    ['closed', '?waitlist=1&availability=closed'],
    ['unavailable', '?waitlist=1&availability=unavailable'],
    ['in normal mode', ''],
  ])('shows no pill and the notify sentence when %s', (_state, search) => {
    // arrange
    // act
    renderPricing(search);

    // assert
    expect(screen.queryByText(WAITLIST_LABEL)).not.toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
    if (search.startsWith('?waitlist=1')) {
      expect(screen.getByText(CLOSED_CARD_SENTENCE)).toBeInTheDocument();
    }
  });

  it('shows the success text after the visitor joins and keeps the pill', async () => {
    // arrange
    const user = userEvent.setup();
    renderPricing('?waitlist=1&places=3');
    const emailInput = screen.getByRole('textbox', { name: /\S/ });
    await user.type(emailInput, 'eli@example.com');

    // act
    await user.click(within(emailInput.closest('form')!).getByRole('button', { name: /\S/ }));
    await screen.findByText('One more step.', {}, JOIN_TIMEOUT);

    // assert
    expect(
      screen.getByText('Check your inbox and click the link in the email to confirm your spot.'),
    ).toBeInTheDocument();
    expect(screen.getByText(WAITLIST_LABEL)).toBeInTheDocument();
  });
});
