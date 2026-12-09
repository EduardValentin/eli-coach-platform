import { render as renderEmail } from '@react-email/render';
import { describe, expect, it } from 'vitest';
import { WaitlistConfirmation, type WaitlistReducedPricing } from './WaitlistConfirmation';

const CONFIRMATION_URL = 'https://evoa.fit/waitlist/confirm#tok-123';

async function markupFor(reducedPricing: WaitlistReducedPricing) {
  return renderEmail(
    <WaitlistConfirmation confirmationUrl={CONFIRMATION_URL} reducedPricing={reducedPricing} />,
  );
}

async function documentFor(reducedPricing: WaitlistReducedPricing) {
  const markup = await markupFor(reducedPricing);

  return new DOMParser().parseFromString(markup, 'text/html');
}

describe('WaitlistConfirmation', () => {
  it('shows the button and the plain link with the given address', async () => {
    // arrange
    // act
    const parsed = await documentFor('offered');

    // assert
    const button = [...parsed.querySelectorAll('a')].find(
      (link) => link.textContent === 'Confirm my email',
    );
    expect(button?.getAttribute('href')).toBe(CONFIRMATION_URL);
    expect(parsed.body.textContent).toContain('Button not working? Copy this link into your browser:');
    expect(parsed.body.textContent).toContain(CONFIRMATION_URL);
    expect(parsed.body.textContent).toContain('This link works for 30 days.');
  });

  it('carries the letter, the sign-off and the closing lines', async () => {
    // arrange
    // act
    const parsed = await documentFor('not-offered');

    // assert
    const text = parsed.body.textContent ?? '';
    expect(text).toContain('WAITLIST');
    expect(text).toContain('One more step.');
    expect(text).toContain('Confirm your email to join the waitlist.');
    expect(text).toContain(
      'Thanks for signing up. Press the button below, then confirm on the page that opens. That finishes your signup.',
    );
    expect(text).toContain('— Eli');
    expect(text).toContain("Didn't sign up? Ignore this email and nothing happens.");
    expect(text).toContain('contact@evoa.fit');
  });

  it('mentions reduced-price spots only when one was free at sending', async () => {
    // arrange
    const sentence =
      "Reduced-price spots go to the first people who confirm, so don't leave it too long.";

    // act
    const offered = await markupFor('offered');
    const notOffered = await markupFor('not-offered');

    // assert
    expect(offered).toContain(sentence.replace("'", '&#x27;'));
    expect(notOffered).not.toContain('Reduced-price');
  });

  it.each(['offered', 'not-offered'] as const)('names no number of spots when %s', async (reducedPricing) => {
    // arrange
    // act
    const markup = await markupFor(reducedPricing);

    // assert
    expect(markup).not.toMatch(/\d+\s*spots?/i);
  });

  it('leaves out the expectations card', async () => {
    // arrange
    // act
    const markup = await markupFor('offered');

    // assert
    expect(markup).not.toContain('WHAT YOU CAN EXPECT');
  });
});
