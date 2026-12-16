import { screen, waitFor, within } from '@testing-library/react';
import { addDays, format, getDay, startOfDay, subDays } from 'date-fns';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { renderProgramEditor, stubEditorBrowserApis, stubPhoneViewport } from '../../../test/renderProgramEditor';
import { useTraining } from '../../context/TrainingContext';
import { DEMO_JOURNEY_CALL_ID } from '../../context/ClientJourneyContext';
import { usePrograms } from '../../context/ProgramContext';

beforeAll(stubEditorBrowserApis);

afterEach(() => {
  stubEditorBrowserApis();
  vi.useRealTimers();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

const MONDAY = 1;

function rail(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Program sections' });
}

function breadcrumb(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Breadcrumb' });
}

function blockRows(): HTMLElement[] {
  return within(within(screen.getByRole('main')).getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
}

function firstCheckInFormAfter(dayOne: Date): Date {
  let day = addDays(startOfDay(dayOne), 14);
  while (getDay(day) !== MONDAY) day = addDays(day, 1);
  return day;
}

function expectEditorPanelNamedByExistingElements(name: string) {
  const panel = screen.getByRole('tabpanel', { name });
  const labelledBy = (panel.getAttribute('aria-labelledby') ?? '').split(' ').filter(id => id !== '');
  expect(labelledBy.every(id => document.getElementById(id) !== null)).toBe(true);
}

describe('ProgramEditorPage', () => {
  it('opens on the overview for version 1 with three suggested blocks', () => {
    // arrange
    const search = '&pseed=draft&jstage=approved';

    // act
    renderProgramEditor(search);

    // assert
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Jane Doe · v1 draft')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).not.toBeInTheDocument();
    expect(document.title).toBe('Structure · Overview · Jane Doe · Evoa');
    expect(within(rail()).getByRole('button', { name: /^Overview/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Plan overview' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Plan summary' })).not.toBeInTheDocument();
    const rows = blockRows();
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByRole('combobox', { name: 'Type of block 1' })).toHaveTextContent('Foundation');
    expect(within(rows[1]).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Hypertrophy');
    expect(within(rows[2]).getByRole('combobox', { name: 'Type of block 3' })).toHaveTextContent('Deload');
    expect(within(rows[2]).getByRole('spinbutton', { name: 'Weeks of block 3' })).toHaveAccessibleDescription('A deload is always 1 week');
    expect(within(rail()).getByRole('button', { name: '1 Foundation weeks 1–4' })).toBeInTheDocument();
  });

  it('selects a block from the rail and returns through the breadcrumb', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ }));

    // assert
    expect(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ })).toHaveAttribute('aria-current', 'true');
    expect(within(rail()).getByRole('button', { name: /^Overview/ })).not.toHaveAttribute('aria-current');
    expect(within(breadcrumb()).getByRole('heading', { level: 1, name: 'Block 2 · Hypertrophy' }).closest('li')).toHaveAttribute('aria-current', 'page');
    expect(document.title).toBe('Structure · Block 2 · Hypertrophy · Jane Doe · Evoa');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 2, name: 'Hypertrophy' })).toBeInTheDocument();
    expect(within(main).getByRole('region', { name: 'Week' })).toBeInTheDocument();
    await user.click(within(breadcrumb()).getByRole('button', { name: 'Overview' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });

  it('refuses a block duration below the weeks already run', async () => {
    // arrange
    const realNow = new Date();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(subDays(realNow, 15));
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');
    vi.useRealTimers();
    expect(within(rail()).getByRole('button', { name: /^1 Foundation/ })).toHaveAttribute('aria-current', 'true');
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    const weeks = within(blockRows()[0]).getByRole('spinbutton', { name: 'Weeks of block 1' });

    // act
    await user.clear(weeks);
    await user.type(weeks, '1');

    // assert
    expect(screen.getByRole('alert')).toHaveTextContent('This block has already run 3 weeks');
    expect(weeks).toHaveValue(1);
    expect(within(rail()).getByRole('button', { name: /^1 Foundation/ })).toBeInTheDocument();
    await user.tab();
    expect(weeks).toHaveValue(4);
    expect(weeks).toHaveAccessibleDescription('This block has already run 3 weeks');
  });

  it('adds a block after the last one with the previous sessions', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(rail()).getByRole('button', { name: 'Add block' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a block' });
    expect(within(dialog).getByRole('combobox', { name: 'Type' })).toHaveTextContent('Hypertrophy');
    expect(within(dialog).getByRole('spinbutton', { name: 'Weeks' })).toHaveValue(4);
    await user.click(within(dialog).getByRole('button', { name: 'Add block' }));

    // assert
    expect(screen.queryByRole('dialog', { name: 'Add a block' })).not.toBeInTheDocument();
    expect(within(rail()).getByRole('button', { name: /^4 Hypertrophy/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Block 4 · Hypertrophy' })).toHaveFocus();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Hypertrophy block added as block 4'));
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    const rows = blockRows();
    expect(rows).toHaveLength(4);
    expect(within(rows[3]).getByRole('button', { name: /^Open block 4, Hypertrophy: Full Body\b.*3 of 3 sessions$/ })).toHaveTextContent('3 of 3 sessions');
  });

  it('moves a block up with the arrow key on its reorder handle', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    const handle = within(blockRows()[1]).getByRole('button', { name: 'Reorder Hypertrophy block' });
    handle.focus();

    // act
    await user.keyboard('{ArrowUp}');

    // assert
    const rows = blockRows();
    expect(within(rows[0]).getByRole('combobox', { name: 'Type of block 1' })).toHaveTextContent('Hypertrophy');
    expect(within(rows[1]).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Foundation');
    expect(within(rows[0]).getByRole('button', { name: 'Reorder Hypertrophy block' })).toHaveFocus();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Hypertrophy block moved to position 1 of 3'));
    expect(within(rail()).getByRole('button', { name: /^1 Hypertrophy/ })).toBeInTheDocument();
  });

  it('removes an upcoming block with its row remove button once she confirms', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(blockRows()[2]).getByRole('button', { name: 'Remove block 3, Deload' }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Remove block 3?' })).getByRole('button', { name: 'Remove block' }));

    // assert
    expect(blockRows()).toHaveLength(2);
  });

  it('lists what a block row removal would lose and keeps the block when she cancels', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    const remove = within(blockRows()[0]).getByRole('button', { name: /^Remove block 1, / });

    // act
    await user.click(remove);
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove block 1?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    // assert
    expect(blockRows()).toHaveLength(3);
    await waitFor(() => expect(remove).toHaveFocus());
  });

  it('moves focus to the next block row after a confirmed removal, else the previous one', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(blockRows()[1]).getByRole('button', { name: /^Remove block 2, / }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Remove block 2?' })).getByRole('button', { name: 'Remove block' }));

    // assert
    await waitFor(() => expect(within(blockRows()[1]).getByRole('button', { name: /^Open block 2, / })).toHaveFocus());

    // act
    await user.click(within(blockRows()[1]).getByRole('button', { name: /^Remove block 2, / }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Remove block 2?' })).getByRole('button', { name: 'Remove block' }));

    // assert
    await waitFor(() => expect(within(blockRows()[0]).getByRole('button', { name: /^Open block 1, / })).toHaveFocus());
  });

  it('moves focus to the place heading once the last block is removed and again after using the suggestion', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    for (const position of [3, 2]) {
      await user.click(within(blockRows()[position - 1]).getByRole('button', { name: new RegExp(`^Remove block ${position}, `) }));
      await user.click(within(await screen.findByRole('alertdialog', { name: `Remove block ${position}?` })).getByRole('button', { name: 'Remove block' }));
    }

    // act
    await user.click(within(blockRows()[0]).getByRole('button', { name: /^Remove block 1, / }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Remove block 1?' })).getByRole('button', { name: 'Remove block' }));

    // assert
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toHaveFocus());

    // act
    await user.click(screen.getByRole('button', { name: 'Use suggestion' }));

    // assert
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toHaveFocus());
    expect(blockRows().length).toBeGreaterThan(0);
  });

  it('opens a block from its row', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(blockRows()[1]).getByRole('button', { name: /^Open block 2, Hypertrophy: Full Body\b.*3 of 3 sessions$/ }));

    // assert
    expect(await screen.findByRole('heading', { level: 2, name: 'Hypertrophy' })).toBeInTheDocument();
  });

  it('names the dated check-in forms on the timeline from day 1', async () => {
    // arrange
    const dayOne = subDays(new Date(), 1);
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');

    // act
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));

    // assert
    const firstForm = firstCheckInFormAfter(dayOne);
    const weeks = within(screen.getByRole('toolbar', { name: 'Plan weeks' })).getAllByRole('button');
    expect(weeks.filter(week => week.getAttribute('aria-label')?.includes(`check-in form ${format(firstForm, 'EEE d MMM')}`))).toHaveLength(1);
  });

  it('reviews the warnings from the top bar without opening the publish dialog', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: /^\d+ things? worth a look$/ }));

    // assert
    const review = screen.getByRole('dialog', { name: 'Review the draft' });
    expect(within(review).getByRole('heading', { name: 'Worth a look' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
  });

  it('draws each reviewed warning as a row: a button with an arrow where it opens a place, plain text where it does not', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ }));
    await user.click(screen.getByRole('combobox', { name: 'Block type' }));
    await user.click(screen.getByRole('option', { name: 'Strength' }));
    await user.click(screen.getByRole('button', { name: /^\d+ things? worth a look$/ }));

    // act
    const list = within(within(screen.getByRole('dialog', { name: 'Review the draft' })).getByRole('region', { name: 'Worth a look' })).getByRole('list');

    // assert
    const opens = within(list).getAllByRole('button', { name: /is trained on fewer than 2 days$/ })[0]!;
    expect(opens.closest('li')!.querySelector('[data-parity$="-arrow"]')).not.toBeNull();
    const plain = within(list).getByText('Strength for a client whose level is beginner');
    expect(within(list).queryByRole('button', { name: /^Strength for a client/ })).not.toBeInTheDocument();
    expect(plain.closest('li')!.querySelector('[data-parity$="-arrow"]')).toBeNull();
  });

  it('opens the block a reviewed warning concerns', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: /^\d+ things? worth a look$/ }));

    // act
    await user.click(within(screen.getByRole('dialog', { name: 'Review the draft' })).getByRole('button', { name: /is trained on fewer than 2 days$/ }));

    // assert
    expect(screen.queryByRole('dialog', { name: 'Review the draft' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: /^Block \d · / })).toBeInTheDocument();
  });

  it('moves focus to the place heading after a warning is chosen from the top-bar list', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: /^\d+ things? worth a look$/ }));

    // act
    await user.click(within(screen.getByRole('dialog', { name: 'Review the draft' })).getByRole('button', { name: /is trained on fewer than 2 days$/ }));

    // assert
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: /^Block \d · / })).toHaveFocus());
  });

  it('returns focus to the count when the list is closed with Escape', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    const count = screen.getByRole('button', { name: /^\d+ things? worth a look$/ });
    await user.click(count);

    // act
    await user.keyboard('{Escape}');

    // assert
    expect(screen.queryByRole('dialog', { name: 'Review the draft' })).not.toBeInTheDocument();
    await waitFor(() => expect(count).toHaveFocus());
  });

  it('shows the block header with a calibration switch and the block actions', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));

    // act
    await user.click(screen.getByRole('button', { name: 'Block actions' }));

    // assert
    expect(screen.getByRole('switch', { name: 'Calibration week' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Daily steps' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual([
      'Copy from another client…',
      'Reset to split',
      'Remove block',
    ]);
    expect(screen.queryByRole('button', { name: 'Copy from another client' })).not.toBeInTheDocument();
  });

  it('removes the open block from the block actions and returns to the overview', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(within(rail()).getByRole('button', { name: /^3 Deload/ }));

    // act
    await user.click(screen.getByRole('button', { name: 'Block actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove block' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Remove block 3?' });
    expect(within(confirm).getAllByText(/ · \d+ exercises?$/).length).toBeGreaterThan(0);
    await user.click(within(confirm).getByRole('button', { name: 'Remove block' }));

    // assert
    expect(screen.getByRole('heading', { level: 2, name: 'Plan overview' })).toBeInTheDocument();
    expect(blockRows()).toHaveLength(2);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toHaveFocus());
  });

  it('keeps the current block from being removed', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');

    // act
    await user.click(screen.getByRole('button', { name: 'Block actions' }));

    // assert
    expect(screen.getByRole('menuitem', { name: 'Remove block' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('discards the draft after confirmation and returns to the program page', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');

    // act
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discard draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Discard this draft?' });
    expect(within(dialog).getByText('Everything you changed since version 2 is lost.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Discard draft' }));

    // assert
    expect(await screen.findByText('Program page')).toBeInTheDocument();
  });

  it('discards a first draft and returns to the client page', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discard draft' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Discard this draft?' })).getByRole('button', { name: 'Discard draft' }),
    );

    // assert
    expect(await screen.findByText('Client page')).toBeInTheDocument();
  });

  it('previews the draft as the client sees it in a dialog', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Preview as client' }));

    // assert
    const dialog = screen.getByRole('dialog', { name: 'Preview as client' });
    expect(within(dialog).getByRole('tablist', { name: /^Days of week \d+ of \d+$/ })).toBeInTheDocument();
  });

  it('offers a skip link to the editor before the top bar', () => {
    // arrange / act
    renderProgramEditor('&pseed=draft&jstage=approved');

    // assert
    const skip = screen.getByRole('link', { name: 'Skip to editor' });
    expect(skip).toHaveAttribute('href', '#editor');
    expect(screen.getByRole('main', { name: 'Program editor' })).toHaveAttribute('id', 'editor');
    expect(skip.compareDocumentPosition(screen.getByRole('link', { name: 'Back to Jane Doe' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Editor' })).getByRole('link', { name: 'Back to Jane Doe' })).toBeInTheDocument();
  });

  it('adds a block from the row under the block list and explains the fixed Deload length', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Add block' }));
    const dialog = screen.getByRole('dialog', { name: 'Add a block' });
    await user.click(within(dialog).getByRole('combobox', { name: 'Type' }));
    await user.click(screen.getByRole('option', { name: 'Deload' }));

    // assert
    expect(within(dialog).getByRole('spinbutton', { name: 'Weeks' })).toHaveAccessibleDescription('A Deload lasts one week');
  });

  it('names only the dates of a complete block in the rail and flags empty sessions', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    expect(within(rail()).getByRole('button', { name: '2 Hypertrophy weeks 5–10' })).toBeInTheDocument();
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));

    // act
    await user.click(screen.getByRole('combobox', { name: 'Split' }));
    await user.click(screen.getByRole('option', { name: 'Upper / Lower' }));
    await user.click(within(screen.getByRole('alertdialog', { name: 'Change the split?' })).getByRole('button', { name: 'Rebuild sessions' }));

    // assert
    expect(within(rail()).getByRole('button', { name: /^1 Foundation weeks 1–4 \d+ sessions? empty$/ })).toBeInTheDocument();
  });

  it('puts a plan problem under the block it names and marks it in the rail', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    const type = within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' });

    // act
    await user.click(type);
    await user.click(screen.getByRole('option', { name: 'Foundation' }));

    // assert
    const typeAfter = within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' });
    expect(typeAfter).toHaveAccessibleDescription('Foundation must be the first block');
    expect(typeAfter).toHaveAttribute('aria-invalid', 'true');
    expect(within(rail()).getByRole('button', { name: /^2 Foundation has a problem/ })).toBeInTheDocument();
  });

  it('counts blocking problems in the top bar and lists them in the review', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' }));
    await user.click(screen.getByRole('option', { name: 'Foundation' }));

    // act
    await user.click(screen.getByRole('button', { name: '1 problem to fix before publishing' }));

    // assert
    const review = screen.getByRole('dialog', { name: 'Review the draft' });
    expect(within(review).getByRole('heading', { name: 'Before you can publish' })).toBeInTheDocument();
    expect(within(review).getByRole('button', { name: 'Foundation must be the first block' })).toBeInTheDocument();
  });

  it('shows the editor skeleton while the program loads', () => {
    // arrange
    const search = '&pseed=draft&jstage=approved&pload=loading';

    // act
    renderProgramEditor(search);

    // assert
    expect(screen.getByRole('status')).toHaveTextContent('Loading the program editor');
    expect(screen.getByRole('main', { name: 'Program editor' })).toContainElement(screen.getByRole('heading', { level: 1, name: 'Program editor' }));
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toHaveAttribute('href', '/coach/clients/c1');
  });

  it('offers a retry when the program could not be loaded', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pload=failed');
    expect(screen.getByRole('main', { name: 'Program editor' })).toContainElement(screen.getByRole('heading', { level: 1, name: "The program couldn't be loaded" }));
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toHaveAttribute('href', '/coach/clients/c1');

    // act
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });

  it('leads to the program setup when the client has no program yet', () => {
    // arrange
    const search = '&pseed=none&jstage=approved';

    // act
    renderProgramEditor(search);

    // assert
    expect(screen.getByRole('main', { name: 'Program editor' })).toContainElement(screen.getByRole('heading', { level: 1, name: 'No program yet' }));
    expect(screen.getByRole('link', { name: 'Back to Jane Doe' })).toHaveAttribute('href', '/coach/clients/c1');
    expect(screen.getByRole('link', { name: 'Set up program' })).toHaveAttribute('href', '/coach/clients/c1/program/new');
  });

  it('says why the language is fixed once a version is published', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));

    // act
    await user.hover(screen.getByRole('button', { name: 'Why the language is fixed' }));

    // assert
    expect(await screen.findByText('Fixed once a version is published')).toBeInTheDocument();
  });

  it('keeps the draft and says so when discarding fails', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready&pwrite=fails');
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discard draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Discard this draft?' });

    // act
    await user.click(within(dialog).getByRole('button', { name: 'Discard draft' }));

    // assert
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The draft wasn’t discarded and nothing changed. Try again.');
    expect(screen.queryByText('Program page')).not.toBeInTheDocument();
  });

  it('says Discarding… on its button while the discard is under way', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=version-one');
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Discard draft' }));
    const dialog = screen.getByRole('dialog', { name: 'Discard this draft?' });

    // act
    await user.click(within(dialog).getByRole('button', { name: 'Discard draft' }));

    // assert
    expect(within(dialog).getByRole('button', { name: 'Discarding…' })).toBeDisabled();
    expect(await screen.findByText('Client page')).toBeInTheDocument();
  });

  it('gives way to the changed-elsewhere dialog when the server answers a publish as changed elsewhere', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=version-one&pwrite=changed-elsewhere');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // act
    await user.click(within(screen.getByRole('dialog', { name: 'Publish version 1' })).getByRole('button', { name: 'Publish anyway' }));

    // assert
    const changedElsewhere = await screen.findByRole('alertdialog', { name: 'This draft changed elsewhere' });
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
    await waitFor(() => expect(within(changedElsewhere).getByRole('button', { name: 'Reload' })).toHaveFocus());
    expect(screen.queryByText('Program page')).not.toBeInTheDocument();
  });

  it('shows the count and not the preview in the top bar at the scope of publishing version 1', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=version-one');

    // act
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));
    await user.click(screen.getByRole('combobox', { name: 'Split' }));
    await user.click(screen.getByRole('option', { name: 'Upper / Lower' }));
    await user.click(within(screen.getByRole('alertdialog', { name: 'Change the split?' })).getByRole('button', { name: 'Rebuild sessions' }));

    // assert
    expect(screen.queryByRole('button', { name: 'Preview as client' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /to fix before publishing$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  });

  it('shows the count and not the preview in the top bar at the scope of reading the program week by week', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=week-reading');

    // act
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));
    await user.click(screen.getByRole('combobox', { name: 'Split' }));
    await user.click(screen.getByRole('option', { name: 'Upper / Lower' }));
    await user.click(within(screen.getByRole('alertdialog', { name: 'Change the split?' })).getByRole('button', { name: 'Rebuild sessions' }));

    // assert
    expect(screen.queryByRole('button', { name: 'Preview as client' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /to fix before publishing$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
  });

  it('opens the client preview with focus on its close button', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Preview as client' }));

    // assert
    expect(within(screen.getByRole('dialog', { name: 'Preview as client' })).getByRole('button', { name: 'Close' })).toHaveFocus();
  });
  it('names the editor panel by the Structure tab beside it', () => {
    // arrange
    // act
    renderProgramEditor('&pseed=draft&jstage=approved');

    // assert
    expectEditorPanelNamedByExistingElements('Structure');
  });
});

describe('ProgramEditorPage on a phone', () => {
  it('names the editor panel while the outline with its tabs is closed', () => {
    // arrange
    stubPhoneViewport();

    // act
    renderProgramEditor('&pseed=draft&jstage=approved');

    // assert
    expect(screen.queryByRole('tablist', { name: 'Editing mode' })).not.toBeInTheDocument();
    expectEditorPanelNamedByExistingElements('Structure');
  });

  it('opens the outline as a modal sheet and keeps the rest out of reach', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    expect(screen.queryByRole('complementary', { name: 'Program outline' })).not.toBeInTheDocument();

    // act
    await user.click(screen.getByRole('button', { name: 'Program sections' }));

    // assert
    const sheet = screen.getByRole('dialog', { name: 'Program outline' });
    expect(sheet).toContainElement(document.activeElement as HTMLElement);
    expect(screen.getByRole('button', { name: 'Program sections', hidden: true })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByRole('main', { name: 'Program editor' })).not.toBeInTheDocument();
  });

  it('returns focus to the outline toggle after switching mode in the sheet', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: 'Program sections' }));

    // act
    await user.click(within(screen.getByRole('dialog', { name: 'Program outline' })).getByRole('tab', { name: 'Texts' }));

    // assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Program sections' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: 'Program outline' })).not.toBeInTheDocument();
    expect(document.title).toBe('Texts · Overview · Jane Doe · Evoa');
  });

  it('returns focus to the outline toggle after choosing a section in the sheet', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: 'Program sections' }));

    // act
    await user.click(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ }));

    // assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Program sections' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: 'Program outline' })).not.toBeInTheDocument();
    expect(document.title).toBe('Structure · Block 2 · Hypertrophy · Jane Doe · Evoa');
  });

  it('closes the outline sheet on Escape with focus back on its toggle', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: 'Program sections' }));

    // act
    await user.keyboard('{Escape}');

    // assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Program sections' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: 'Program outline' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Program sections' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('returns focus to the draft actions after the client profile opened from them closes', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Client profile' }));
    expect(screen.getByRole('dialog', { name: 'Jane Doe' })).toBeInTheDocument();

    // act
    await user.keyboard('{Escape}');

    // assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Draft actions' })).toHaveFocus());
    expect(screen.queryByRole('dialog', { name: 'Jane Doe' })).not.toBeInTheDocument();
  });

  it('keeps the preview out of the draft actions at the scope of publishing version 1', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=version-one');

    // act
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));

    // assert
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Client profile', 'Discard draft']);
  });

  it('moves the preview and the client profile into the draft actions', async () => {
    // arrange
    stubPhoneViewport();
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Draft actions' }));

    // assert
    expect(screen.getAllByRole('menuitem').map(item => item.textContent)).toEqual(['Preview as client', 'Client profile', 'Discard draft']);
  });
});


describe('ProgramEditorPage with an archived exercise', () => {
  const SQUAT = 'Barbell Back Squat';

  let training: ReturnType<typeof useTraining>;

  function TrainingProbe(): ReactNode {
    training = useTraining();
    return null;
  }

  function archive(...names: string[]) {
    const ids = names.map(name => training.exercises.find(exercise => exercise.name === name)?.id ?? '');
    act(() => ids.forEach(id => training.archiveExercise(id)));
  }

  async function openFirstBlock() {
    const user = renderProgramEditor('&pseed=draft&jstage=approved', { beside: <TrainingProbe /> });
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation\b/ }));
    return user;
  }

  function squatCard(): HTMLElement {
    return within(screen.getByRole('article', { name: 'Full Body A' })).getByRole('article', { name: new RegExp(`^A ${SQUAT}`) });
  }

  it('opens the detail of an archived exercise from its card, marked archived and without the library link', async () => {
    // arrange
    const user = await openFirstBlock();
    archive(SQUAT);

    // act
    await user.click(within(squatCard()).getByRole('button', { name: SQUAT, description: /^archived/ }));

    // assert
    const detail = screen.getByRole('dialog', { name: SQUAT });
    expect(within(detail).getByText('archived')).toBeInTheDocument();
    expect(within(detail).queryByRole('link', { name: 'Edit in exercise library' })).not.toBeInTheDocument();
  });

  it("lists an archived substitution with its badge in the row's Substitutions", async () => {
    // arrange
    const user = await openFirstBlock();
    archive('Leg Press');

    // act
    await user.click(within(squatCard()).getByRole('button', { name: `Details for ${SQUAT}` }));

    // assert
    const substitutions = within(squatCard()).getByRole('group', { name: 'Substitutions' });
    expect(within(substitutions).getByRole('button', { name: /^Leg Press.*archived/ })).toBeInTheDocument();
  });
});

describe('ProgramEditorPage on a later draft', () => {
  const LATER = '&jstage=approved&pscope=new-version';
  const UNDER_WAY = `${LATER}&jready=five-weeks-ago`;

  function dayOneDaysAgo(days: number): Date {
    return startOfDay(subDays(new Date(), days));
  }

  function longDate(day: Date): string {
    return format(day, 'd MMMM');
  }

  function shortRange(start: Date, end: Date): string {
    return start.getMonth() === end.getMonth() ? `${format(start, 'd')}–${format(end, 'd MMM')}` : `${format(start, 'd MMM')}–${format(end, 'd MMM')}`;
  }

  async function openOverview(search: string) {
    const user = renderProgramEditor(search);
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    return user;
  }

  async function choose(user: ReturnType<typeof renderProgramEditor>, combobox: HTMLElement, option: string) {
    await user.click(combobox);
    await user.click(screen.getByRole('option', { name: option }));
  }

  it('opens on the block she is in, judged by the published plan even when the draft holds it shorter', () => {
    // act
    renderProgramEditor(`${UNDER_WAY}&pseed=draft-short-block`);

    // assert
    expect(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Block 2 · Hypertrophy' })).toBeInTheDocument();
  });

  it('opens on the overview when the block she is in is missing from the draft', () => {
    // act
    renderProgramEditor(`${UNDER_WAY}&pseed=draft-off-place`);

    // assert
    expect(within(rail()).getByRole('button', { name: /^Overview/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });

  it('stays on the overview it opened on once the started blocks are restored', async () => {
    // arrange
    const user = renderProgramEditor(`${UNDER_WAY}&pseed=draft-off-place`);
    const alert = within(screen.getByRole('main')).getByRole('alert');

    // act
    await user.click(within(alert).getByRole('button', { name: 'Restore started blocks' }));

    // assert
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toHaveFocus();
    expect(within(rail()).getByRole('button', { name: /^Overview/ })).toHaveAttribute('aria-current', 'true');
  });

  it('opens on the overview once the plan has run out, even with a block added after it', () => {
    // act
    renderProgramEditor(`${LATER}&jready=after-plan&pseed=draft-after-plan`);

    // assert
    expect(within(rail()).getByRole('button', { name: /^Overview/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
  });

  it('shows the level as fixed on a later draft and says why', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=versions-and-draft`);
    const settings = within(screen.getByRole('main')).getByRole('group', { name: 'Program settings' });
    expect(within(settings).queryByRole('combobox', { name: 'Level' })).not.toBeInTheDocument();
    expect(within(settings).getByText('Beginner')).toBeInTheDocument();

    // act
    await user.hover(within(settings).getByRole('button', { name: 'Why the level is fixed' }));

    // assert
    expect(await screen.findByText('Fixed once a version is published')).toBeInTheDocument();
  });

  it('keeps the level a choice on a first draft', async () => {
    // arrange
    const search = '&jstage=approved&pscope=new-version&pseed=draft';

    // act
    await openOverview(search);

    // assert
    const settings = within(screen.getByRole('main')).getByRole('group', { name: 'Program settings' });
    expect(within(settings).getByRole('combobox', { name: 'Level' })).toBeInTheDocument();
  });

  it('keeps the started blocks in place on the overview and leaves the upcoming one movable', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=versions-and-draft`);
    const foundationEnded = addDays(dayOneDaysAgo(35), 27);

    // act
    const [foundation, hypertrophy, deload] = blockRows();
    const remove = within(foundation).getByRole('button', { name: 'Remove block 1, Foundation' });
    within(deload).getByRole('button', { name: 'Reorder Deload block' }).focus();
    await user.keyboard('{ArrowUp}');

    // assert
    expect(within(foundation).queryByRole('button', { name: /^Reorder/ })).not.toBeInTheDocument();
    expect(within(foundation).queryByRole('combobox')).not.toBeInTheDocument();
    expect(within(foundation).queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(within(foundation).getByText('Foundation')).toBeInTheDocument();
    expect(within(foundation).getByText('4 weeks')).toBeInTheDocument();
    expect(within(foundation).getByText(`· ended ${longDate(foundationEnded)}`)).toBeInTheDocument();
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    await user.hover(remove);
    expect(remove).toHaveAccessibleDescription('A block that has started stays in the plan.');
    expect(within(hypertrophy).queryByRole('button', { name: /^Reorder/ })).not.toBeInTheDocument();
    expect(within(hypertrophy).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Hypertrophy');
    expect(within(hypertrophy).getByRole('spinbutton', { name: 'Weeks of block 2' })).toHaveValue(6);
    expect(within(hypertrophy).getByText('· week 2 of 6')).toBeInTheDocument();
    expect(within(blockRows()[2]).getByRole('button', { name: 'Reorder Deload block' })).toBeInTheDocument();
    expect(within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Hypertrophy');
  });

  it('refuses fewer weeks than the current block has run, on the overview and in its settings', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=versions-and-draft`);
    const weeks = within(blockRows()[1]).getByRole('spinbutton', { name: 'Weeks of block 2' });

    // act
    await user.clear(weeks);
    await user.type(weeks, '1');

    // assert
    expect(weeks).toHaveValue(1);
    expect(weeks).toHaveAttribute('aria-invalid', 'true');
    expect(weeks).toHaveAccessibleDescription('This block has already run 2 weeks');
    expect(screen.getByRole('alert')).toHaveTextContent('This block has already run 2 weeks');
    expect(within(blockRows()[1]).getByText('· week 2 of 6')).toBeInTheDocument();
    await user.tab();
    expect(weeks).toHaveValue(6);
    expect(weeks).toHaveAccessibleDescription('This block has already run 2 weeks');
    await user.clear(weeks);
    await user.type(weeks, '7');
    expect(screen.queryByText('This block has already run 2 weeks')).not.toBeInTheDocument();
    expect(weeks).not.toHaveAttribute('aria-invalid');
    await user.click(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ }));
    const settingsWeeks = screen.getByRole('spinbutton', { name: 'Weeks' });
    await user.clear(settingsWeeks);
    await user.type(settingsWeeks, '1');
    expect(settingsWeeks).toHaveValue(1);
    expect(settingsWeeks).toHaveAccessibleDescription('This block has already run 2 weeks');
    expect(screen.getByRole('alert')).toHaveTextContent('This block has already run 2 weeks');
    await user.tab();
    expect(settingsWeeks).toHaveValue(7);
  });

  it('takes a length typed digit by digit through a refused first digit', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=versions-and-draft`);
    const weeks = within(blockRows()[1]).getByRole('spinbutton', { name: 'Weeks of block 2' });

    // act
    await user.clear(weeks);
    await user.type(weeks, '12');

    // assert
    expect(weeks).toHaveValue(12);
    expect(weeks).not.toHaveAttribute('aria-invalid');
    expect(within(blockRows()[1]).getByText('· week 2 of 12')).toBeInTheDocument();
  });

  it('refuses turning the block she is in into a Deload once a second week has started', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=versions-and-draft`);
    const type = within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' });

    // act
    await choose(user, type, 'Deload');

    // assert
    expect(type).toHaveTextContent('Hypertrophy');
    expect(type).toHaveAttribute('aria-invalid', 'true');
    expect(type).toHaveAccessibleDescription('This block has already run 2 weeks. A Deload lasts one week.');
    expect(screen.getByRole('alert')).toHaveTextContent('This block has already run 2 weeks. A Deload lasts one week.');
  });

  it('lets the block she is in become a Deload in its first week', async () => {
    // arrange
    const realNow = new Date();
    const user = renderProgramEditor(`${UNDER_WAY}&pseed=versions-and-draft`);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(subDays(realNow, 7));
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    expect(within(blockRows()[1]).getByText('· week 1 of 6')).toBeInTheDocument();

    // act
    await choose(user, within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' }), 'Deload');

    // assert
    expect(within(blockRows()[1]).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Deload');
    expect(screen.queryByText(/A Deload lasts one week\./)).not.toBeInTheDocument();
  });

  it('names a missing started block and puts every started block back from the overview', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=draft-off-place`);
    const alert = within(screen.getByRole('main')).getByRole('alert');
    expect(alert).toHaveTextContent('This draft would move Jane from where she is in the plan.Hypertrophy, block 2, has started and is missing.');
    expect(within(blockRows()[0]).getByText('6 weeks')).toBeInTheDocument();
    expect(within(blockRows()[0]).getByText('Foundation ended at 4 weeks. Its length cannot change.')).toBeInTheDocument();
    expect(within(rail()).getByRole('button', { name: /^1 Foundation has a problem/ })).toBeInTheDocument();

    // act
    await user.click(within(alert).getByRole('button', { name: 'Restore started blocks' }));

    // assert
    expect(within(screen.getByRole('main')).queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toHaveFocus();
    expect(await screen.findByText('Started blocks restored')).toBeInTheDocument();
    const rows = blockRows();
    expect(rows).toHaveLength(3);
    expect(within(rows[0]).getByText('4 weeks')).toBeInTheDocument();
    expect(within(rows[1]).getByRole('combobox', { name: 'Type of block 2' })).toHaveTextContent('Hypertrophy');
    expect(within(rows[2]).getByRole('combobox', { name: 'Type of block 3' })).toHaveTextContent('Deload');
    expect(screen.getByRole('button', { name: 'Publish' })).not.toHaveAttribute('aria-disabled');
    expect(screen.queryByRole('button', { name: /to fix before publishing$/ })).not.toBeInTheDocument();
  });

  it('reads a current block held shorter than the weeks run as that week alone, refused until she raises it', async () => {
    // arrange
    const user = await openOverview(`${UNDER_WAY}&pseed=draft-short-block`);
    const row = blockRows()[1];
    const weeks = within(row).getByRole('spinbutton', { name: 'Weeks of block 2' });
    expect(within(rail()).getByRole('button', { name: /^2 Hypertrophy has a problem week 2$/ })).toBeInTheDocument();
    expect(within(row).getByText('· week 2')).toBeInTheDocument();
    expect(weeks).toHaveAttribute('aria-invalid', 'true');
    expect(weeks).toHaveAccessibleDescription('Hypertrophy has already run 2 weeks');

    // act
    await user.clear(weeks);
    await user.type(weeks, '2');

    // assert
    expect(screen.queryByText('Hypertrophy has already run 2 weeks')).not.toBeInTheDocument();
    expect(weeks).not.toHaveAttribute('aria-invalid');
    expect(within(rail()).getByRole('button', { name: /^2 Hypertrophy week 2 of 2$/ })).toBeInTheDocument();
  });

  it('dates a block added after the plan ran out and says where she would start in it', async () => {
    // arrange
    const user = await openOverview(`${LATER}&jready=after-plan&pseed=draft-after-plan`);
    const added = addDays(dayOneDaysAgo(96), 77);
    const rows = blockRows();

    // act
    const weeks = within(rows[3]).getByRole('spinbutton', { name: 'Weeks of block 4' });
    await user.clear(weeks);
    await user.type(weeks, '6');

    // assert
    rows.slice(0, 3).forEach(row => expect(within(row).queryByRole('combobox')).not.toBeInTheDocument());
    expect(within(rows[3]).getByRole('button', { name: 'Reorder Hypertrophy block' })).toBeInTheDocument();
    expect(within(rows[3]).getByRole('combobox', { name: 'Type of block 4' })).toBeInTheDocument();
    expect(weeks).toHaveValue(6);
    expect(within(rows[3]).getByText(`· ${shortRange(added, addDays(added, 41))} ·`, { exact: false })).toBeInTheDocument();
    expect(within(rows[3]).getByText('Jane would start in week 3')).toBeInTheDocument();
    expect(weeks).toHaveAccessibleDescription('2 weeks have already passed. Add 2 weeks to give her the whole block.');
    expect(within(rail()).getByRole('button', { name: new RegExp(`^4 Hypertrophy from ${longDate(added)} Jane would start in week 3`) })).toBeInTheDocument();
    await user.click(within(rows[3]).getByRole('button', { name: 'Remove block 4, Hypertrophy' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Remove/ }));
    expect(blockRows()).toHaveLength(3);
  });

  it('names a male client by his own pronouns in the place alert', async () => {
    // arrange
    const query = `${UNDER_WAY}&pseed=draft-off-place&jgender=male`;

    // act
    await openOverview(query);

    // assert
    const alert = within(screen.getByRole('main')).getByRole('alert');
    expect(alert).toHaveTextContent('This draft would move Jane from where he is in the plan.');
  });

  it('names a client who chose not to say by their own pronouns in the weeks hint', async () => {
    // arrange
    const overview = `${LATER}&jready=after-plan&pseed=draft-after-plan&jgender=prefer-not-to-say`;

    // act
    await openOverview(overview);

    // assert
    const weeks = within(blockRows()[3]).getByRole('spinbutton', { name: 'Weeks of block 4' });
    expect(weeks).toHaveAccessibleDescription('2 weeks have already passed. Add 2 weeks to give them the whole block.');
  });

  it('shows the empty sessions of an ended Deload muted and counts only the added block', async () => {
    // arrange
    const search = `${LATER}&jready=after-plan&pseed=draft-after-plan`;

    // act
    await openOverview(search);

    // assert
    const deloadEntry = within(rail()).getByRole('button', { name: /^3 Deload ended/ });
    expect(within(deloadEntry).getByText('3 sessions empty')).not.toHaveClass('text-warning');
    expect(within(blockRows()[2]).getByText('0 of 3 sessions')).toHaveClass('text-muted-foreground');
    expect(within(blockRows()[3]).getByText('0 of 3 sessions')).not.toHaveClass('text-muted-foreground');
    expect(screen.getByRole('button', { name: '1 problem to fix before publishing' })).toBeInTheDocument();
  });

  it('gives an ended Deload row no hint about its length', async () => {
    // arrange
    const search = `${LATER}&jready=after-plan&pseed=draft-after-plan`;

    // act
    await openOverview(search);

    // assert
    const deload = blockRows()[2];
    expect(within(deload).getByText('1 week')).toBeInTheDocument();
    expect(within(deload).queryByText('A deload is always 1 week')).not.toBeInTheDocument();
  });

  it('opens a draft whose blocks are out of place without changing it', async () => {
    // arrange
    let latest: string | null = null;
    function DraftProbe(): ReactNode {
      const navigate = useNavigate();
      const draft = usePrograms().programFor(DEMO_JOURNEY_CALL_ID)?.versions.find(version => version.state === 'draft');
      latest = draft ? JSON.stringify(draft.content) : null;
      return (
        <button type="button" onClick={() => navigate(`/coach/clients/c1/program/draft${window.location.search}`)}>
          Open the builder
        </button>
      );
    }
    const user = renderProgramEditor(`${UNDER_WAY}&pseed=draft-off-place`, { path: '/coach/clients/c1/program', beside: <DraftProbe /> });
    await screen.findByText('Program page');
    const seeded = latest;

    // act
    await user.click(screen.getByRole('button', { name: 'Open the builder' }));
    await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));

    // assert
    expect(seeded).not.toBeNull();
    expect(latest).toBe(seeded);
  });
});

describe('the program editor as the document story ships it', () => {
  const OPEN_LAST_BLOCK = async (user: ReturnType<typeof renderProgramEditor>) => user.click(within(rail()).getByRole('button', { name: /^3 Deload/ }));

  it('offers no Texts tab, no Continue to texts and no Preview as client in the documents scope', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&pscope=documents');

    // act
    await OPEN_LAST_BLOCK(user);

    // assert
    expect(screen.queryByRole('tab', { name: 'Texts' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Editing mode' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Structure' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Continue to texts' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview as client' })).not.toBeInTheDocument();
  });

  it('offers all three at the full scope', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await OPEN_LAST_BLOCK(user);

    // assert
    const modes = screen.getByRole('tablist', { name: 'Editing mode' });
    expect(within(modes).getByRole('tab', { name: 'Structure' })).toBeInTheDocument();
    expect(within(modes).getByRole('tab', { name: 'Texts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue to texts' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview as client' })).toBeInTheDocument();
  });

  it('opens the structure from a direct address to the texts in the documents scope', () => {
    // arrange
    const texts = { path: '/coach/clients/c1/program/draft/texts' };

    // act
    renderProgramEditor('&pseed=draft&jstage=approved&pscope=documents', texts);

    // assert
    expect(document.title).toMatch(/^Structure · /);
  });

  it('opens the texts from a direct address to the texts at the full scope', () => {
    // arrange
    const texts = { path: '/coach/clients/c1/program/draft/texts' };

    // act
    renderProgramEditor('&pseed=draft&jstage=approved', texts);

    // assert
    expect(document.title).toMatch(/^Texts · /);
  });
});
