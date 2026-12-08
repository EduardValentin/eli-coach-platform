import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderPortalRoute } from '../../test/renderPortalRoute';
import { StoreProvider } from '../context/StoreContext';
import { Pricing } from './Pricing';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));

const WAITLIST_LABEL = 'Waitlist pricing — only 10 spots at these prices';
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

describe('the pricing page waitlist label and counter', () => {
  it.each([
    ['?waitlist=1', '10 of 10 spots left'],
    ['?waitlist=1&places=3', '3 of 10 spots left'],
    ['?waitlist=1&places=2', '2 of 10 spots left'],
    ['?waitlist=1&places=1', '1 of 10 spots left'],
  ])('names the total and the spots left for %s', (search, counter) => {
    // arrange
    // act
    renderPricing(search);

    // assert
    expect(screen.getByText(WAITLIST_LABEL)).toBeInTheDocument();
    expect(screen.getByText(counter)).toBeInTheDocument();
  });

  it.each([
    ['closed', '?waitlist=1&availability=closed'],
    ['unavailable', '?waitlist=1&availability=unavailable'],
    ['in normal mode', ''],
  ])('shows neither the label nor the counter when %s', (_state, search) => {
    // arrange
    // act
    renderPricing(search);

    // assert
    expect(screen.queryByText(WAITLIST_LABEL)).not.toBeInTheDocument();
    expect(screen.queryByText(/spots left/)).not.toBeInTheDocument();
  });

  it('keeps the counter unchanged after the visitor joins', async () => {
    // arrange
    const user = userEvent.setup();
    renderPricing('?waitlist=1&places=3');
    const emailInput = screen.getByRole('textbox', { name: /\S/ });
    await user.type(emailInput, 'eli@example.com');

    // act
    await user.click(within(emailInput.closest('form')!).getByRole('button', { name: /\S/ }));
    await screen.findByText("You're in. Keep an eye on your inbox.", {}, JOIN_TIMEOUT);

    // assert
    expect(screen.getByText('3 of 10 spots left')).toBeInTheDocument();
  });
});
