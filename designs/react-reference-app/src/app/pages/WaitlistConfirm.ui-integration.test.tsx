import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { WaitlistConfirm } from './WaitlistConfirm';
import { AppProvider, useAppState } from '../context/AppContext';

const WAIT = { timeout: 4000 };
const TEST_TIMEOUT_MS = 20000;

function PlacesProbe() {
  const { appState } = useAppState();

  return <output aria-label="places left">{appState.waitlistReducedPricingPlacesRemaining}</output>;
}

function renderConfirmation(token: string, devParams = '') {
  const address = `/waitlist/confirm${devParams}#${token}`;
  window.history.replaceState({}, '', address);

  render(
    <MemoryRouter initialEntries={[address]}>
      <AppProvider>
        <PlacesProbe />
        <Routes>
          <Route element={<WaitlistConfirm />} path="/waitlist/confirm" />
          <Route element={<p>landing page</p>} path="/" />
        </Routes>
      </AppProvider>
    </MemoryRouter>,
  );
}

async function openReady(token: string, devParams = '') {
  renderConfirmation(token, devParams);
  await screen.findByRole('heading', { level: 1, name: 'Confirm your email' }, WAIT);

  return screen.getByRole('button', { name: 'Confirm my email' });
}

function expectNoSpotCount() {
  expect(document.body.textContent).not.toMatch(/\d+\s*spots?\b/i);
}

afterEach(() => {
  window.history.replaceState({}, '', '/');
  window.sessionStorage.clear();
});

describe('WaitlistConfirm opening a link', () => {
  it(
    'shows the ready page with its button and leaves the places untouched',
    async () => {
      // arrange
      renderConfirmation('open-fresh');

      // act
      const heading = await screen.findByRole(
        'heading',
        { level: 1, name: 'Confirm your email' },
        WAIT,
      );

      // assert
      expect(screen.getByRole('main')).toHaveAccessibleName('Waitlist confirmation');
      expect(screen.getByText('Waitlist')).toBeInTheDocument();
      expect(heading).toBeInTheDocument();
      expect(
        screen.getByText(
          'Press the button to confirm your email and finish joining the waitlist.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Confirm my email' })).toBeEnabled();
      expect(screen.getByLabelText('places left')).toHaveTextContent('10');
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(document.querySelector('[data-parity="confirm-icon"]')).not.toBeNull();
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'shows a confirmed link with a spot directly, without the button',
    async () => {
      // arrange
      renderConfirmation('open-reserved', '?confirmlink=confirmed-reserved');

      // act
      await screen.findByRole('heading', { level: 1, name: "You're in." }, WAIT);

      // assert
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(
        screen.getByText(
          "Your email is confirmed and a reduced-price spot is yours. I'll email you when coaching opens.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'shows a confirmed link at regular pricing directly, without the button',
    async () => {
      // arrange
      renderConfirmation('open-regular', '?confirmlink=confirmed-regular');

      // act
      await screen.findByRole('heading', { level: 1, name: "You're on the list." }, WAIT);

      // assert
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'tells a link that is not valid so and offers the way home',
    async () => {
      // arrange
      renderConfirmation('open-invalid', '?confirmlink=invalid');

      // act
      await screen.findByRole('heading', { level: 1, name: "This link isn't valid anymore." }, WAIT);

      // assert
      expect(
        screen.getByText(
          "It may have expired or been replaced by a newer one. Enter your email again and I'll send you a fresh link.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'shows the server failure with a way to try again when opening fails',
    async () => {
      // arrange
      renderConfirmation('open-fails', '?confirmlink=opening-fails');

      // act
      await screen.findByRole('heading', { level: 1, name: 'Something went wrong on our end.' }, WAIT);

      // assert
      expect(screen.getByText('Try again in a moment.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );
});

describe('WaitlistConfirm trying again after an opening failure', () => {
  it(
    'opens the link again when Try again is pressed',
    async () => {
      // arrange
      const user = userEvent.setup();
      renderConfirmation('open-retry', '?confirmlink=opening-fails');
      await screen.findByRole('button', { name: 'Try again' }, WAIT);

      // act
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // assert
      expect(screen.getByText('Checking your link…')).toBeInTheDocument();
      await screen.findByRole('button', { name: 'Try again' }, WAIT);
    },
    TEST_TIMEOUT_MS,
  );
});

describe('WaitlistConfirm pressing the button', () => {
  it(
    'reserves a spot while places are left, lowers the count and moves focus to the heading',
    async () => {
      // arrange
      const user = userEvent.setup();
      const button = await openReady('press-places', '?places=4');

      // act
      await user.click(button);

      // assert
      const heading = await screen.findByRole('heading', { level: 1, name: "You're in." }, WAIT);
      await waitFor(() => expect(heading).toHaveFocus());
      expect(screen.getByLabelText('places left')).toHaveTextContent('3');
      expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'confirms at regular pricing when no place is left and keeps the count',
    async () => {
      // arrange
      const user = userEvent.setup();
      const button = await openReady('press-none', '?availability=closed');

      // act
      await user.click(button);

      // assert
      const heading = await screen.findByRole('heading', { level: 1, name: "You're on the list." }, WAIT);
      await waitFor(() => expect(heading).toHaveFocus());
      expect(screen.getByLabelText('places left')).toHaveTextContent('0');
      expect(
        screen.getByText(
          "Your email is confirmed. The reduced-price spots were taken before you confirmed, so this signup is at regular pricing. I'll email you when coaching opens.",
        ),
      ).toBeInTheDocument();
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'shows the link as not valid when it was replaced between opening and pressing',
    async () => {
      // arrange
      const user = userEvent.setup();
      const button = await openReady('press-replaced', '?confirmpress=link-replaced');

      // act
      await user.click(button);

      // assert
      await screen.findByRole('heading', { level: 1, name: "This link isn't valid anymore." }, WAIT);
      expect(screen.getByLabelText('places left')).toHaveTextContent('10');
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'keeps the button disabled and busy while the press is in flight',
    async () => {
      // arrange
      const user = userEvent.setup();
      const button = await openReady('press-busy');

      // act
      await user.click(button);

      // assert
      const busyButton = screen.getByRole('button');
      expect(busyButton).toBeDisabled();
      expect(busyButton).toHaveAttribute('aria-busy', 'true');
      await screen.findByRole('heading', { level: 1, name: "You're in." }, WAIT);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'stays ready with an alert and a pressable button, focused, when the press fails',
    async () => {
      // arrange
      const user = userEvent.setup();
      const button = await openReady('press-fails', '?confirmpress=fails');

      // act
      await user.click(button);

      // assert
      const alert = await screen.findByRole('alert', undefined, WAIT);
      expect(alert).toHaveTextContent('Something went wrong on our end. Try again in a moment.');
      expect(screen.getByRole('heading', { level: 1, name: 'Confirm your email' })).toBeInTheDocument();
      const retry = screen.getByRole('button', { name: 'Confirm my email' });
      expect(retry).toBeEnabled();
      expect(retry).toHaveFocus();
      expect(screen.getByLabelText('places left')).toHaveTextContent('10');
      expectNoSpotCount();
    },
    TEST_TIMEOUT_MS,
  );
});
