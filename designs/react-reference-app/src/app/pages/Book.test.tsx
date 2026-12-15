import { useEffect } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UserEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Book } from './Book';
import { AppProvider } from '../context/AppContext';
import { StoreProvider } from '../context/StoreContext';
import { AssessmentCallProvider } from '../context/AssessmentCallContext';
import { ClientJourneyProvider } from '../context/ClientJourneyContext';
import { CheckinProvider, useCheckins } from '../context/CheckinContext';
import { NotificationProvider } from '../context/NotificationContext';
import { checkinSlotAt } from '../domain/checkins';
import { formatSlotTime } from '../utils/dateFormatters';

const TODAY = new Date('2026-03-02T06:00:00.000Z');
const VISITOR_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const BOOKING_WAIT = { timeout: 4000 };
// Nine fields, four Radix selects and a calendar per flow: the CI runner needs
// more than vitest's 5s default for the booking tests.
const BOOKING_FLOW = { timeout: 15000 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

function HoldCheckinAt({ startsAt }: { startsAt: Date }) {
  const { coachInitiateCheckin } = useCheckins();

  useEffect(() => {
    coachInitiateCheckin({ clientId: 'c2', clientName: 'Jessica Alba', ...checkinSlotAt(startsAt) });
  }, [coachInitiateCheckin, startsAt]);

  return null;
}

function renderBook(search = '', heldCheckinAt?: Date) {
  window.history.replaceState({}, '', `/book${search}`);
  const user = userEvent.setup();

  render(
    <MemoryRouter initialEntries={[`/book${search}`]}>
      <AppProvider>
        <StoreProvider>
            <AssessmentCallProvider>
              <ClientJourneyProvider>
                <NotificationProvider>
                <CheckinProvider>
                  {heldCheckinAt && <HoldCheckinAt startsAt={heldCheckinAt} />}
                  <Book />
                </CheckinProvider>
                </NotificationProvider>
              </ClientJourneyProvider>
            </AssessmentCallProvider>
        </StoreProvider>
      </AppProvider>
    </MemoryRouter>,
  );

  return user;
}

function openDayButtons(): HTMLButtonElement[] {
  return Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      'td[data-day] button:not([disabled])',
    ),
  );
}

async function pickFirstOpenDay(user: UserEvent) {
  await waitFor(() => expect(openDayButtons().length).toBeGreaterThan(0));
  await user.click(openDayButtons()[0]);
}

const TIME_NAME = /^\d{1,2}:\d{2}\s?(AM|PM)$/i;

function timeButtons(): HTMLElement[] {
  return screen.queryAllByRole('button', { name: TIME_NAME });
}

async function pickFirstOpenSlot(user: UserEvent) {
  await pickFirstOpenDay(user);
  const times = await screen.findAllByRole('button', { name: TIME_NAME });
  await user.click(times[0]);
}

function chosenCall(): string {
  return within(screen.getByRole('complementary', { name: 'About the call' }))
    .getByText(TIME_NAME).parentElement!.textContent!;
}

async function reachDetails(user: UserEvent) {
  await pickFirstOpenSlot(user);
  await user.click(screen.getByRole('button', { name: 'Continue to your details' }));
  await screen.findByRole('heading', { level: 2, name: 'Almost there' });
}

async function chooseOption(user: UserEvent, field: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }));
  await user.click(await screen.findByRole('option', { name: option }));
}

function calendarDayButton(dayKey: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    `td[data-day="${dayKey}"] button`,
  );
  if (!button) throw new Error(`No calendar day ${dayKey}`);
  return button;
}

async function chooseBirthDate(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Date of birth (required)' }));
  await chooseOption(user, 'Year', '1994');
  await chooseOption(user, 'Month', 'March');
  await user.click(calendarDayButton('1994-03-14'));
}

async function fillDetails(user: UserEvent) {
  await user.type(screen.getByRole('textbox', { name: 'First name (required)' }), 'Jane');
  await user.type(screen.getByRole('textbox', { name: 'Last name (required)' }), 'Doe');
  await user.type(screen.getByRole('textbox', { name: 'Email Address (required)' }), 'jane@example.com');
  await chooseBirthDate(user);
  await chooseOption(user, 'Gender (required)', 'Female');
  await chooseOption(user, 'Primary goal (required)', 'Build strength');
  await chooseOption(user, 'Country (required)', 'Romania');
}

describe('Book', BOOKING_FLOW, () => {
  it('does not offer an hour a check-in holds', async () => {
    // arrange
    const held = new Date('2026-03-02T15:00:00.000Z');
    const user = renderBook('', held);

    // act
    await pickFirstOpenDay(user);

    // assert
    const times = (await screen.findAllByRole('button', { name: TIME_NAME })).map(
      (time) => time.textContent,
    );
    expect(times).not.toContain(formatSlotTime(held, VISITOR_TIME_ZONE));
    expect(times).toContain(
      formatSlotTime(new Date('2026-03-02T16:00:00.000Z'), VISITOR_TIME_ZONE),
    );
  });

  it('sends the visitor to the not-found page while the site is in waitlist mode', async () => {
    // arrange
    // act
    renderBook('?waitlist=1');

    // assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Free Call')).not.toBeInTheDocument();
  });

  it('titles the page once and labels its landmarks', async () => {
    // arrange
    // act
    renderBook();

    // assert
    const headings = await screen.findAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Free Call');
    expect(
      screen.getByRole('main', { name: 'Book a free call' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('complementary', { name: 'About the call' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Select a Date & Time' }),
    ).toBeInTheDocument();
  });

  it('says why each closed day cannot be picked', async () => {
    // arrange
    renderBook();

    // act
    await waitFor(() => expect(openDayButtons().length).toBeGreaterThan(0));

    // assert
    expect(
      screen.getAllByRole('button', { name: /No open slots$/ }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole('button', { name: /Past day$/ }).length,
    ).toBeGreaterThan(0);
  });

  it('offers the times only once a day is picked, naming no zone', async () => {
    // arrange
    const user = renderBook();
    await waitFor(() => expect(openDayButtons().length).toBeGreaterThan(0));

    // act
    const timesBeforeADayIsPicked = timeButtons();
    await user.click(openDayButtons()[0]);

    // assert
    expect(timesBeforeADayIsPicked).toHaveLength(0);
    expect(
      await screen.findAllByRole('button', { name: TIME_NAME }),
    ).not.toHaveLength(0);
    expect(screen.queryByText(/timezone|time zone|GMT/i)).not.toBeInTheDocument();
  });

  it('lets the visitor continue only once a time is chosen', async () => {
    // arrange
    const user = renderBook();
    await pickFirstOpenDay(user);
    const continueButton = screen.getByRole('button', {
      name: 'Select a date and time',
    });

    // act
    await user.click((await screen.findAllByRole('button', { name: TIME_NAME }))[0]);

    // assert
    expect(continueButton).toHaveAccessibleName('Continue to your details');
    expect(continueButton).toBeEnabled();
    expect(timeButtons()[0]).toHaveAttribute('aria-pressed', 'true');
  });

  it('clears the chosen time when the visitor picks another day', async () => {
    // arrange
    const user = renderBook();
    await pickFirstOpenSlot(user);

    // act
    await user.click(openDayButtons()[1]);

    // assert
    expect(
      screen.getByRole('button', { name: 'Select a date and time' }),
    ).toBeDisabled();
  });

  it('moves focus to the details heading and shows the chosen call beside it', async () => {
    // arrange
    const user = renderBook();
    await pickFirstOpenSlot(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Continue to your details' }));

    // assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Almost there' }),
    ).toHaveFocus();
    expect(chosenCall()).toMatch(/^\w+day, \w+ \d{1,2}, \d{4}/);
  });

  it('names the required details as required and leaves phone and notes unmarked', async () => {
    // arrange
    const user = renderBook();

    // act
    await reachDetails(user);

    // assert
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Last name (required)' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Email Address (required)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Date of birth (required)' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Gender (required)' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Primary goal (required)' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Country (required)' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Phone' })).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: 'Anything to share beforehand?' }),
    ).toBeInTheDocument();
  });

  it('tells a promo sign-up to use the same email, before any email error', async () => {
    // arrange
    const user = renderBook();

    // act
    await reachDetails(user);

    // assert
    const email = screen.getByRole('textbox', { name: 'Email Address (required)' });
    expect(email).toHaveAccessibleDescription(
      'Signed up for a promo? Use the same email so it applies to you.',
    );
    const hint = document.getElementById('email-hint');
    expect(hint?.tagName).toBe('P');
    expect(hint).toHaveClass('text-sm', 'text-text-muted');
    expect(hint).toHaveAttribute('data-parity', 'email-hint');
  });

  it('moves focus to the times heading when the visitor goes back to them', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Back to the times' }));

    // assert
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Select a Date & Time' }),
    ).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Continue to your details' }),
    ).toBeEnabled();
  });

  it('reopens the calendar on the month of a next-month day picked from the overflow row', async () => {
    // arrange
    vi.setSystemTime(new Date('2026-03-05T06:00:00.000Z'));
    const user = renderBook();
    await waitFor(() => expect(openDayButtons().length).toBeGreaterThan(0));
    const overflowDay = document.querySelector<HTMLButtonElement>(
      'td[data-outside] button:not([disabled])',
    );
    expect(overflowDay).not.toBeNull();
    const overflowDayKey = overflowDay!.closest('td')!.getAttribute('data-day');
    await user.click(overflowDay!);
    await user.click((await screen.findAllByRole('button', { name: TIME_NAME }))[0]);
    await user.click(screen.getByRole('button', { name: 'Continue to your details' }));
    await screen.findByRole('heading', { level: 2, name: 'Almost there' });

    // act
    await user.click(screen.getByRole('button', { name: 'Back to the times' }));

    // assert
    expect(await screen.findByRole('grid', { name: 'April 2026' })).toBeInTheDocument();
    const selectedCell = screen.getByRole('gridcell', { selected: true });
    expect(selectedCell).toHaveAttribute('data-day', overflowDayKey);
    expect(selectedCell).not.toHaveAttribute('data-outside');
    expect(selectedCell.querySelector('button')).toHaveAttribute('tabindex', '0');
  });

  it('explains each rejected detail under its field and keeps the chosen time', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);
    const callBefore = chosenCall();

    // act
    await user.type(screen.getByRole('textbox', { name: 'Email Address (required)' }), 'not-an-address');
    await user.type(screen.getByLabelText('Phone number'), '12ab');
    await user.click(screen.getByLabelText('Anything to share beforehand?'));
    await user.paste('x'.repeat(1001));
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toHaveAccessibleDescription(
      'Enter your first name, up to 60 characters.',
    );
    expect(screen.getByRole('textbox', { name: 'Last name (required)' })).toHaveAccessibleDescription(
      'Enter your last name, up to 60 characters.',
    );
    expect(screen.getByRole('textbox', { name: 'Email Address (required)' })).toHaveAccessibleDescription(
      'Signed up for a promo? Use the same email so it applies to you. Enter a valid email address.',
    );
    expect(screen.getByRole('button', { name: 'Date of birth (required)' })).toHaveAccessibleDescription(
      'Choose your date of birth.',
    );
    expect(screen.getByRole('combobox', { name: 'Gender (required)' })).toHaveAccessibleDescription(
      'Choose an option.',
    );
    expect(
      screen.getByRole('combobox', { name: 'Primary goal (required)' }),
    ).toHaveAccessibleDescription('Choose your primary goal.');
    expect(screen.getByRole('combobox', { name: 'Country (required)' })).toHaveAccessibleDescription(
      'Choose your country.',
    );
    expect(screen.getByLabelText('Phone number')).toHaveAccessibleDescription(
      'Enter a phone number with digits only, 4 to 14 digits after the country code.',
    );
    expect(
      screen.getByLabelText('Anything to share beforehand?'),
    ).toHaveAccessibleDescription('Keep your note under 1000 characters.');
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toHaveFocus();
    expect(chosenCall()).toBe(callBefore);
  });

  it('offers no birth date that would make the visitor under 18 on the booking day', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);
    await user.click(screen.getByRole('button', { name: 'Date of birth (required)' }));

    // act
    await chooseOption(user, 'Year', '2008');
    await chooseOption(user, 'Month', 'March');

    // assert
    expect(calendarDayButton('2008-03-03')).toBeDisabled();
    expect(calendarDayButton('2008-03-02')).toBeEnabled();
    expect(screen.queryByRole('option', { name: '2009' })).toBeNull();

    // act
    await user.click(calendarDayButton('2008-03-02'));

    // assert
    expect(screen.getByRole('button', { name: 'Date of birth (required)' })).toHaveTextContent('2 March 2008');
  });

  it('moves focus to the first rejected detail', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);
    await user.type(screen.getByRole('textbox', { name: 'First name (required)' }), 'Jane');
    await user.type(screen.getByRole('textbox', { name: 'Last name (required)' }), 'Doe');
    await user.type(screen.getByRole('textbox', { name: 'Email Address (required)' }), 'not-an-address');

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    expect(screen.getByRole('textbox', { name: 'Email Address (required)' })).toHaveFocus();
  });

  it('preselects the calling code from the country and books without a phone', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);

    // act
    await fillDetails(user);

    // assert
    expect(
      screen.getByRole('combobox', { name: 'Country calling code' }),
    ).toHaveTextContent('+40 RO');
    expect(screen.getByLabelText('Phone number')).toHaveValue('');

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    expect(
      await screen.findByRole('heading', { level: 2, name: "You're booked!" }, BOOKING_WAIT),
    ).toBeInTheDocument();
  });

  it('keeps every detail when the visitor goes back to the times and returns', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);
    await fillDetails(user);
    await user.type(screen.getByLabelText('Phone number'), '0712 345 678');

    // act
    await user.click(screen.getByRole('button', { name: 'Back to the times' }));
    await user.click(
      await screen.findByRole('button', { name: 'Continue to your details' }),
    );
    await screen.findByRole('heading', { level: 2, name: 'Almost there' });

    // assert
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toHaveValue('Jane');
    expect(screen.getByRole('textbox', { name: 'Last name (required)' })).toHaveValue('Doe');
    expect(screen.getByRole('button', { name: 'Date of birth (required)' })).toHaveTextContent('14 March 1994');
    expect(screen.getByRole('combobox', { name: 'Gender (required)' })).toHaveTextContent('Female');
    expect(screen.getByRole('combobox', { name: 'Primary goal (required)' })).toHaveTextContent(
      'Build strength',
    );
    expect(screen.getByRole('combobox', { name: 'Country (required)' })).toHaveTextContent('Romania');
    expect(screen.getByLabelText('Phone number')).toHaveValue('0712 345 678');
  });

  it('confirms a booked call with its time, length and a way to join it, naming no zone', async () => {
    // arrange
    const user = renderBook();
    await reachDetails(user);
    await fillDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    expect(
      await screen.findByRole('heading', { level: 2, name: "You're booked!" }, BOOKING_WAIT),
    ).toHaveFocus();
    expect(
      screen.getByText(/A confirmation with your join link is on its way to/),
    ).toHaveTextContent('jane@example.com');
    expect(screen.getByText('30 minutes')).toBeInTheDocument();
    expect(
      screen.getByText(
        (content, element) =>
          element?.tagName === 'P' && /\d{1,2}:\d{2}\s?(AM|PM)\s*$/i.test(content),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(VISITOR_TIME_ZONE.replace('/', '\\/')))).toBeNull();
    expect(screen.queryByText(/GMT/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Join the call' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Return to Home' })).toHaveAttribute('href', '/');
  });

  it('returns to the times with an explanation when the chosen one was taken', async () => {
    // arrange
    const user = renderBook('?booking=slot_unavailable');
    await reachDetails(user);
    await fillDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    const alert = await screen.findByRole('alert', {}, BOOKING_WAIT);
    expect(alert).toHaveTextContent(/taken while you were filling in your details/i);
    expect(
      screen.getByRole('heading', { level: 2, name: 'Select a Date & Time' }),
    ).toHaveFocus();
    expect(
      screen.getByRole('button', { name: 'Select a date and time' }),
    ).toBeDisabled();
  });

  it('refuses the booking without revealing anything about another call', async () => {
    // arrange
    const user = renderBook('?booking=booking_refused');
    await reachDetails(user);
    const callBefore = chosenCall();
    await fillDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    const alert = await screen.findByRole('alert', {}, BOOKING_WAIT);
    expect(alert).toHaveTextContent(
      "We couldn't book this call. Email us and we'll sort it out.",
    );
    expect(screen.getByRole('link', { name: 'contact@evoa.fit' })).toHaveAttribute(
      'href',
      'mailto:contact@evoa.fit',
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'Almost there' }),
    ).toBeInTheDocument();
    expect(chosenCall()).toBe(callBefore);
    expect(screen.getByRole('textbox', { name: 'First name (required)' })).toHaveValue('Jane');
    expect(screen.getByRole('textbox', { name: 'Last name (required)' })).toHaveValue('Doe');
    expect(screen.getByRole('textbox', { name: 'Email Address (required)' })).toHaveValue('jane@example.com');
    expect(alert).not.toHaveTextContent(/\bon\b|\d{1,2}:\d{2}|join/i);
    expect(screen.queryByRole('link', { name: /join/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="/join"]')).not.toBeInTheDocument();
  });

  it('offers a retry and a way to reach Eli when the server fails', async () => {
    // arrange
    const user = renderBook('?booking=server_error');
    await reachDetails(user);
    await fillDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    const alert = await screen.findByRole('alert', {}, BOOKING_WAIT);
    expect(alert).toHaveTextContent(/went wrong on our end/i);
    expect(screen.getByRole('link', { name: 'contact@evoa.fit' })).toHaveAttribute(
      'href',
      'mailto:contact@evoa.fit',
    );
    expect(screen.getByRole('button', { name: 'Schedule Call' })).toBeEnabled();
  });

  it('rejects an email the server will not accept, without losing the details', async () => {
    // arrange
    const user = renderBook('?booking=invalid_email');
    await reachDetails(user);
    await fillDetails(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Schedule Call' }));

    // assert
    const alert = await screen.findByRole('alert', {}, BOOKING_WAIT);
    expect(alert).toHaveTextContent(/doesn't look right/i);
    expect(screen.getByRole('textbox', { name: 'Email Address (required)' })).toHaveValue('jane@example.com');
  });

  it('offers a retry when the open times cannot be loaded', async () => {
    // arrange
    // act
    renderBook('?bookingslots=unavailable');

    // assert
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent("We couldn't load the open times just now.");
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });
});
