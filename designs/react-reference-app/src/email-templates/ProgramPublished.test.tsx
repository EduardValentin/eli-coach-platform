import { render as renderEmail } from '@react-email/render';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ProgramPublished,
  type ProgramPublishedProps,
} from './ProgramPublished';

const PROGRAM_URL = 'https://evoa.fit/portal/program';

async function mountProgramPublished(props: ProgramPublishedProps) {
  const html = await renderEmail(<ProgramPublished {...props} />);
  const parsed = new DOMParser().parseFromString(html, 'text/html');

  render(<div dangerouslySetInnerHTML={{ __html: parsed.body.innerHTML }} />);

  return parsed;
}

describe('ProgramPublished', () => {
  it('tells her the program is ready and sends her to her Program page', async () => {
    // arrange
    const props: ProgramPublishedProps = {
      variant: 'first',
      clientName: 'Sofia',
      coachName: 'Eli',
      programUrl: PROGRAM_URL,
    };

    // act
    const parsed = await mountProgramPublished(props);

    // assert
    expect(parsed.title).toBe('Your program is ready');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your program is ready' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Hi Sofia,')).toBeInTheDocument();
    expect(
      screen.getByText(
        "I've built your program from your answers. It's in your portal now, week by week, with how to do each exercise.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'See your program' }),
    ).toHaveAttribute('href', PROGRAM_URL);
    expect(screen.getByText('— Eli')).toBeInTheDocument();
    expect(parsed.documentElement.lang).toBe('en');
  });

  it('tells her the program was updated when a later version is published', async () => {
    // arrange
    const props: ProgramPublishedProps = {
      variant: 'later',
      clientName: 'Sofia',
      coachName: 'Eli',
      programUrl: PROGRAM_URL,
    };

    // act
    const parsed = await mountProgramPublished(props);

    // assert
    expect(parsed.title).toBe('Eli updated your program');
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Your program was updated',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "I've made changes to your program. Your portal now shows the updated plan, so follow that one from here on.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'See your program' }),
    ).toHaveAttribute('href', PROGRAM_URL);
  });

  it.each(['first', 'later'] as const)(
    'says nothing of the program itself in the %s version',
    async (variant) => {
      // arrange
      const props: ProgramPublishedProps = { variant, programUrl: PROGRAM_URL };

      // act
      await mountProgramPublished(props);

      // assert
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/version \d|week \d/i);
    },
  );
});
