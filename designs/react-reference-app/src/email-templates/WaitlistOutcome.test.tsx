import { render as renderEmail } from '@react-email/render';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  WaitlistOutcome,
  type WaitlistOutcomeVariant,
} from './WaitlistOutcome';

async function mountWaitlistOutcome(variant: WaitlistOutcomeVariant) {
  const html = await renderEmail(<WaitlistOutcome variant={variant} />);
  const parsed = new DOMParser().parseFromString(html, 'text/html');

  render(<div dangerouslySetInnerHTML={{ __html: parsed.body.innerHTML }} />);
}

async function renderedMarkup(variant: WaitlistOutcomeVariant) {
  return renderEmail(<WaitlistOutcome variant={variant} />);
}

describe('WaitlistOutcome', () => {
  it.each(['reduced', 'regular'] as const)('has the eyebrow "Waitlist" in the %s variant', async (variant) => {
    // arrange
    // act
    const markup = await renderedMarkup(variant);

    // assert
    expect(markup).toContain('>WAITLIST<');
    expect(markup).not.toContain('CONFIRMED');
  });

  it.each(['reduced', 'regular'] as const)('shows the plan line "Every coaching plan" in the hero of the %s variant', async (variant) => {
    // arrange
    await mountWaitlistOutcome(variant);

    // act
    const planLine = screen.getByText('Every coaching plan');

    // assert
    expect(planLine).toHaveStyle({
      display: 'inline-block',
      borderRadius: '999px',
      padding: '7px 14px',
      textTransform: 'uppercase',
    });
  });

  it('places the regular-pricing allocation before the confirmation, not at joining', async () => {
    // arrange
    // act
    const markup = await renderedMarkup('regular');

    // assert
    expect(markup).toContain('Reduced-price spots were already full.');
    expect(markup).not.toContain('full when you joined');
    expect(markup).toContain(
      'You joined the waitlist successfully. Reduced-price spots were taken before you confirmed.',
    );
    expect(markup).toContain(
      'You joined successfully. Reduced-price spots were taken before you confirmed.',
    );
  });

  it.each(['reduced', 'regular'] as const)('names no number of spots in the %s variant', async (variant) => {
    // arrange
    // act
    const markup = await renderedMarkup(variant);

    // assert
    expect(markup).not.toMatch(/\d+\s*spots?/i);
  });

  it('keeps the reduced-pricing round small without naming who it is for', async () => {
    // arrange
    const variant: WaitlistOutcomeVariant = 'reduced';

    // act
    await mountWaitlistOutcome(variant);

    // assert
    expect(
      screen.getByText(
        'Thanks for jumping on the waitlist. I keep this round small on purpose — only a handful of people, so I can actually be there for each of you.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/handful of women/)).not.toBeInTheDocument();
  });

  it('asks a reduced-price sign-up to book with this email address', async () => {
    // arrange
    const line =
      'When you book your free assessment call, use this email address so your reduced price applies.';

    // act
    const markup = await renderedMarkup('reduced');

    // assert
    expect(markup).toContain(line);
  });

  it('leaves the same-email line out of the regular outcome', async () => {
    // arrange
    // act
    const markup = await renderedMarkup('regular');

    // assert
    expect(markup).not.toContain('use this email address so your reduced price applies');
  });
});
