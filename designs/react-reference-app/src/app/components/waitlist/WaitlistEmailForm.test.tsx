import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { WaitlistEmailForm } from './WaitlistEmailForm';

const launchConfetti = vi.hoisted(() => vi.fn());
const submitWaitlistEmail = vi.hoisted(() => vi.fn());
let prefersReducedMotion = false;
const reducedMotionListeners = new Set<() => void>();

vi.mock('canvas-confetti', () => ({
  default: launchConfetti,
}));

vi.mock('../../services/waitlistService', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('../../services/waitlistService')
  >();

  return {
    ...actual,
    submitWaitlistEmail,
  };
});

describe('WaitlistEmailForm', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        get matches() {
          return (
            query === '(prefers-reduced-motion)' && prefersReducedMotion
          );
        },
        media: query,
        onchange: null,
        addEventListener: (_event: string, listener: () => void) => {
          reducedMotionListeners.add(listener);
        },
        removeEventListener: (_event: string, listener: () => void) => {
          reducedMotionListeners.delete(listener);
        },
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });

  beforeEach(() => {
    preferFullMotion();
    launchConfetti.mockClear();
    submitWaitlistEmail.mockReset();
    submitWaitlistEmail.mockResolvedValue({ success: true });
  });

  afterAll(() => {
    reducedMotionListeners.clear();
    vi.unstubAllGlobals();
  });

  it('submits and replaces the form when reduced motion is requested', async () => {
    // arrange
    const user = userEvent.setup();
    renderUnderReducedMotionPreference(
      <WaitlistEmailForm availability="available" variant="light" />,
    );
    await user.type(screen.getByRole('textbox', { name: /\S/ }), 'reduced@example.com');

    // act
    await user.click(screen.getByRole('button', { name: /\S/ }));
    await waitFor(() => {
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });

    // assert
    expect(submitWaitlistEmail).toHaveBeenCalledWith('reduced@example.com');
    expect(launchConfetti).toHaveBeenCalledOnce();
  });

  it('moves focus to the confirmation message after a successful signup', async () => {
    // arrange
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <WaitlistEmailForm availability="available" variant="dark" />
      </MemoryRouter>,
    );
    await user.type(screen.getByRole('textbox', { name: /\S/ }), 'eli@example.com');

    // act
    await user.click(screen.getByRole('button', { name: /\S/ }));

    // assert
    await waitFor(() => {
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement).toHaveTextContent('One more step.');
    });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows the two-line confirmation message and launches confetti once', async () => {
    // arrange
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <WaitlistEmailForm availability="available" variant="dark" />
      </MemoryRouter>,
    );
    await user.type(screen.getByRole('textbox', { name: /\S/ }), 'eli@example.com');

    // act
    await user.click(screen.getByRole('button', { name: /\S/ }));

    // assert
    expect(await screen.findByText('One more step.')).toBeInTheDocument();
    expect(
      screen.getByText('Check your inbox and click the link in the email to confirm your spot.'),
    ).toBeInTheDocument();
    expect(launchConfetti).toHaveBeenCalledOnce();
  });

  it('shows submission errors immediately when reduced motion is requested', async () => {
    // arrange
    const user = userEvent.setup();
    submitWaitlistEmail.mockRejectedValueOnce(new Error('submission failed'));
    renderUnderReducedMotionPreference(
      <WaitlistEmailForm availability="available" variant="light" />,
    );
    await user.type(screen.getByRole('textbox', { name: /\S/ }), 'invalid');

    // act
    await user.click(screen.getByRole('button', { name: /\S/ }));
    const alert = await screen.findByRole('alert', {}, { timeout: 2000 });

    // assert
    expect(alert).toBeVisible();
    expect(submitWaitlistEmail).toHaveBeenCalledWith('invalid');
  });

  it.each([
    {
      availability: 'available' as const,
      email: 'new@example.com',
    },
    {
      availability: 'closed' as const,
      email: 'alreadyregistered@mail.com',
    },
  ])(
    'shows the same success and celebration after $availability submission',
    async ({ availability, email }) => {
      // arrange
      const user = userEvent.setup();
      renderWaitlistForm(
        <WaitlistEmailForm availability={availability} variant="light" />,
      );
      await user.type(screen.getByRole('textbox', { name: /\S/ }), email);

      // act
      await user.click(screen.getByRole('button', { name: /\S/ }));
      await waitFor(() => {
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      });

      // assert
      expect(submitWaitlistEmail).toHaveBeenCalledWith(email);
      expect(launchConfetti).toHaveBeenCalledOnce();
    },
  );

  it('keeps the unavailable state open for ordinary signup', async () => {
    // arrange
    const user = userEvent.setup();
    renderWaitlistForm(<WaitlistEmailForm availability={null} variant="dark" />);
    const emailInput = screen.getByRole('textbox', { name: /\S/ });

    // act
    await user.type(emailInput, 'visitor@example.com');

    // assert
    expect(emailInput).toBeEnabled();
    expect(screen.getByRole('button', { name: /\S/ })).toBeEnabled();
  });

  it('shows one consent sentence whose only link is Privacy Policy, before the email controls', () => {
    // arrange
    renderWaitlistForm(
      <WaitlistEmailForm availability="available" variant="light" />,
    );

    // act
    const links = screen.getAllByRole('link');
    const notice = screen.getByRole('link', { name: 'Privacy Policy' }).closest('p');
    const emailInput = screen.getByRole('textbox', { name: /\S/ });

    // assert
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/privacy']);
    expect(links[0]).toHaveTextContent('Privacy Policy');
    if (!notice) {
      throw new Error('Expected the consent link to sit in a paragraph.');
    }
    expect(notice.textContent).toBe('By joining, you agree to the Evoa Privacy Policy.');
    expect(
      notice.compareDocumentPosition(emailInput) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

});

function preferFullMotion() {
  prefersReducedMotion = false;
  notifyReducedMotionListeners();
}

function preferReducedMotion() {
  prefersReducedMotion = true;
  notifyReducedMotionListeners();
}

function notifyReducedMotionListeners() {
  reducedMotionListeners.forEach((listener) => {
    listener();
  });
}

function renderUnderReducedMotionPreference(element: ReactElement) {
  preferReducedMotion();
  const reducedMotionWarning = vi
    .spyOn(console, 'warn')
    .mockImplementation(() => undefined);

  const result = renderWaitlistForm(element);

  reducedMotionWarning.mockRestore();
  return result;
}

function renderWaitlistForm(element: ReactElement) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}
