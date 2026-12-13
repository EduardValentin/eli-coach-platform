import { screen, waitFor, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { renderProgramEditor, stubEditorBrowserApis } from '../../../../test/renderProgramEditor';
import { useAppState } from '../../../context/AppContext';

beforeAll(stubEditorBrowserApis);

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

type User = ReturnType<typeof userEvent.setup>;

function rail(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Program sections' });
}

function publishDialog(version = 1): HTMLElement {
  return screen.getByRole('dialog', { name: `Publish version ${version}` });
}

async function choose(user: User, combobox: HTMLElement, option: string) {
  await user.click(combobox);
  await user.click(screen.getByRole('option', { name: option }));
}

const AT_SCOPE = '&pseed=draft&jstage=approved&pscope=version-one';
const SAVE_WAIT = { timeout: 3000 };
const PUBLISH_PROMISE = 'The client sees this version as soon as you publish it.';
const NOT_SAVED_COPY = 'A connection or server problem is stopping your latest changes from saving, so this version can’t be published yet. Saving keeps trying.';

function LetDraftSavesWork() {
  const { setAppState } = useAppState();
  return (
    <button type="button" onClick={() => setAppState({ draftSave: 'works' })}>
      Let draft saves work
    </button>
  );
}

function renderAtScope(search = ''): User {
  return renderProgramEditor(`${AT_SCOPE}${search}`, { beside: <LetDraftSavesWork /> });
}

function dialogPublish(): HTMLElement {
  return within(publishDialog()).getByRole('button', { name: /^(Publish|Publish anyway|Saving…|Publishing…)$/ });
}

function footerOf(button: HTMLElement): HTMLElement {
  return button.closest<HTMLElement>('[data-parity="sheet-footer"]')!;
}

async function changeLevel(user: User) {
  await user.click(screen.getByRole('combobox', { name: 'Level' }));
  await user.click(screen.getByRole('option', { name: 'Advanced' }));
}

async function openPublish(user: User) {
  await user.click(screen.getByRole('button', { name: 'Publish' }));
}

async function setSecondBlockToStrength(user: User) {
  await user.click(within(rail()).getByRole('button', { name: /^2 Hypertrophy/ }));
  await choose(user, screen.getByRole('combobox', { name: 'Block type' }), 'Strength');
  await user.click(screen.getByRole('button', { name: 'Publish' }));
}

async function emptyFirstBlock(user: User) {
  await user.click(within(rail()).getByRole('button', { name: /^1 Foundation/ }));
  await choose(user, screen.getByRole('combobox', { name: 'Split' }), 'Upper / Lower');
  await user.click(within(screen.getByRole('alertdialog', { name: 'Change the split?' })).getByRole('button', { name: 'Rebuild sessions' }));
}

describe('PublishDialog', () => {
  it('blocks publishing with an empty first block and lists the problem', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await emptyFirstBlock(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // assert
    const sheet = publishDialog();
    expect(within(sheet).getByRole('button', { name: /^Foundation block 1 has sessions without exercises/ })).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Publish' })).toBeDisabled();
  });

  it('jumps from a listed problem to its block', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await emptyFirstBlock(user);
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // act
    await user.click(within(publishDialog()).getByRole('button', { name: /^Foundation block 1 has sessions without exercises/ }));

    // assert
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Foundation' })).toBeInTheDocument();
  });

  it('publishes version 1, marks the journey program-ready and returns to the program page', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    await user.click(within(publishDialog()).getByRole('button', { name: 'Publish anyway' }));

    // assert
    expect(await screen.findByText('Program page')).toBeInTheDocument();
    expect(await screen.findByText('Version 1 published')).toBeInTheDocument();
  });

  it('publishes over warnings only after "Publish anyway"', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const sheet = publishDialog();
    expect(within(sheet).getByRole('heading', { name: 'Worth a look' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('heading', { name: 'Before you can publish' })).not.toBeInTheDocument();
    expect(screen.queryByText('Program page')).not.toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Publish anyway' }));

    // assert
    expect(await screen.findByText('Program page')).toBeInTheDocument();
  });

  it('confirms without asking for any text', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // assert
    expect(within(publishDialog()).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('publishes a later version without saying what changed', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // act
    await user.click(within(publishDialog(3)).getByRole('button', { name: /^Publish/ }));

    // assert
    expect(await screen.findByText('Version 3 published')).toBeInTheDocument();
  });

  it('holds publishing until the start date on the waiting path and says why', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jstart=waiting');
    const publish = screen.getByRole('button', { name: 'Publish' });
    expect(publish).toHaveAttribute('aria-disabled', 'true');

    // act
    await user.hover(publish);
    await user.click(publish);

    // assert
    expect(await screen.findByText(/^Publishing opens on \d{1,2} [A-Z][a-z]+$/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
  });

  it('opens with focus on "Keep editing" and drops the publish promise while blocked', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved');
    await emptyFirstBlock(user);

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // assert
    expect(within(publishDialog()).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    expect(within(publishDialog()).queryByText('The client sees this version as soon as you publish it.')).not.toBeInTheDocument();
  });

  it('opens with focus on "Keep editing" when publishing is open', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready');

    // act
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // assert
    expect(within(publishDialog(3)).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    expect(publishDialog(3)).toHaveAccessibleDescription('The client sees this version as soon as you publish it.');
  });

  it('keeps the draft and says so when publishing fails', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=two-versions&jstage=program-ready&pwrite=fails');
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    // act
    await user.click(within(publishDialog(3)).getByRole('button', { name: /^Publish/ }));

    // assert
    expect(await within(publishDialog(3)).findByRole('alert')).toHaveTextContent('Publishing didn’t go through. Your draft is unchanged, so try again.');
    expect(screen.queryByText('Program page')).not.toBeInTheDocument();
  });
});

describe('Publishing once her coaching has ended', () => {
  const ENDED_REASON = 'Her coaching has ended, so this draft can’t be published.';

  it('keeps Publish in place, unavailable, and says why on hover', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jsub=ended');
    const publish = screen.getByRole('button', { name: 'Publish' });

    // act
    await user.hover(publish);

    // assert
    expect(await screen.findByText(ENDED_REASON)).toBeInTheDocument();
    expect(publish).toHaveAccessibleDescription(ENDED_REASON);
    expect(publish).toHaveAttribute('aria-disabled', 'true');
    expect(publish).not.toBeDisabled();
    expect(screen.getByText('Jane Doe · v1 draft · coaching ended')).toBeInTheDocument();
  });

  it('never opens the publish dialog from a click, Enter or Space', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jsub=ended');
    const publish = screen.getByRole('button', { name: 'Publish' });

    // act
    await user.click(publish);
    publish.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');

    // assert
    expect(publish).toHaveFocus();
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
  });

  it('gives the ended coaching as the reason over the start date', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jstart=waiting&jsub=ended');
    const publish = screen.getByRole('button', { name: 'Publish' });

    // act
    await user.hover(publish);

    // assert
    expect(await screen.findByText(ENDED_REASON)).toBeInTheDocument();
    expect(screen.queryByText(/^Publishing opens on/)).not.toBeInTheDocument();
  });

  it('keeps editing and names the problems as problems in the draft', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jsub=ended');
    await emptyFirstBlock(user);

    // act
    await user.click(screen.getByRole('button', { name: /^\d+ problems? in the draft$/ }));

    // assert
    const review = screen.getByRole('dialog', { name: 'Review the draft' });
    expect(within(review).getByRole('heading', { name: 'Problems in the draft' })).toBeInTheDocument();
    expect(within(review).queryByRole('heading', { name: 'Before you can publish' })).not.toBeInTheDocument();
    expect(within(review).getByRole('button', { name: /^Foundation block 1 has sessions without exercises/ })).toBeInTheDocument();
  });

  it('still previews the draft as the client sees it', async () => {
    // arrange
    const user = renderProgramEditor('&pseed=draft&jstage=approved&jsub=ended');

    // act
    await user.click(screen.getByRole('button', { name: 'Preview as client' }));

    // assert
    expect(screen.getByRole('dialog', { name: 'Preview as client' })).toBeInTheDocument();
  });
});

describe('PublishDialog at the scope of publishing version 1', () => {
  it('lists "Worth a look" below "Before you can publish" and keeps Publish unavailable', async () => {
    // arrange
    const user = renderAtScope();
    await emptyFirstBlock(user);

    // act
    await openPublish(user);

    // assert
    const sheet = publishDialog();
    const refusals = within(sheet).getByRole('heading', { name: 'Before you can publish' });
    const warnings = within(sheet).getByRole('heading', { name: 'Worth a look' });
    expect(refusals.compareDocumentPosition(warnings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet).not.toHaveAccessibleDescription(PUBLISH_PROMISE);
    expect(dialogPublish()).toHaveTextContent(/^Publish$/);
    expect(dialogPublish()).toBeDisabled();
  });

  it('moves focus to the place heading when a refusal or a warning is chosen', async () => {
    // arrange
    const user = renderAtScope();
    await emptyFirstBlock(user);
    await openPublish(user);

    // act
    await user.click(within(publishDialog()).getByRole('button', { name: /^Foundation block 1 has sessions without exercises/ }));

    // assert
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });

  it('moves focus to the place heading when a warning is chosen', async () => {
    // arrange
    const user = renderAtScope();
    await openPublish(user);

    // act
    await user.click(within(publishDialog()).getAllByRole('button', { name: /is trained on fewer than 2 days$/ })[0]!);

    // assert
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
  });

  it('draws a warning that opens a place as one button named by its message, with an arrow', async () => {
    // arrange
    const user = renderAtScope();
    await setSecondBlockToStrength(user);

    // act
    const list = within(publishDialog()).getByRole('region', { name: 'Worth a look' });
    const row = within(list).getAllByRole('button', { name: /is trained on fewer than 2 days$/ })[0]!;

    // assert
    expect(row.closest('li')!.querySelector('[data-parity$="-arrow"]')).not.toBeNull();
  });

  it('draws a warning that opens no place as plain text without an arrow', async () => {
    // arrange
    const user = renderAtScope();
    await setSecondBlockToStrength(user);

    // act
    const list = within(publishDialog()).getByRole('region', { name: 'Worth a look' });
    const message = within(list).getByText('Strength for a client whose level is beginner');

    // assert
    expect(within(list).queryByRole('button', { name: /^Strength for a client/ })).not.toBeInTheDocument();
    expect(message.closest('li')!.querySelector('[data-parity$="-arrow"]')).toBeNull();
  });

  it('asks only to confirm when nothing refuses, listing what is worth a look', async () => {
    // arrange
    const user = renderAtScope();

    // act
    await openPublish(user);

    // assert
    const sheet = publishDialog();
    expect(sheet).toHaveAccessibleDescription(PUBLISH_PROMISE);
    expect(within(sheet).getByRole('heading', { name: 'Worth a look' })).toBeInTheDocument();
    expect(dialogPublish()).toHaveTextContent(/^Publish anyway$/);
    expect(dialogPublish()).toBeEnabled();
  });

  it('lists each refusal in a named list as a row that opens its block, without the promise', async () => {
    // arrange
    const user = renderAtScope();
    await emptyFirstBlock(user);

    // act
    await openPublish(user);

    // assert
    const sheet = publishDialog();
    const list = within(sheet).getByRole('list', { name: 'Before you can publish' });
    expect(within(list).getByRole('button', { name: 'Foundation block 1 has sessions without exercises before the next check-in form' })).toBeInTheDocument();
    expect(within(sheet).queryByText(PUBLISH_PROMISE)).not.toBeInTheDocument();
    expect(sheet).not.toHaveAccessibleDescription(PUBLISH_PROMISE);
    expect(dialogPublish()).toBeDisabled();
  });

  it('says Saving… on its button while her latest change is saved, and offers Publish once it is, without closing', async () => {
    // arrange
    const user = renderAtScope();
    await changeLevel(user);

    // act
    await openPublish(user);

    // assert
    expect(dialogPublish()).toHaveTextContent('Saving…');
    expect(dialogPublish()).toBeDisabled();
    expect(dialogPublish()).toHaveAttribute('aria-busy', 'true');
    expect(publishDialog()).toHaveAccessibleDescription(PUBLISH_PROMISE);
    await waitFor(() => expect(dialogPublish()).toHaveTextContent(/^Publish anyway$/), SAVE_WAIT);
    expect(dialogPublish()).toBeEnabled();
    expect(dialogPublish()).not.toHaveAttribute('aria-busy');
  });

  it('says why it cannot publish while her latest changes are not saved, and offers Publish once trying again saves them', async () => {
    // arrange
    const user = renderAtScope('&pdraft=fails');
    await changeLevel(user);
    await screen.findByRole('alert', undefined, SAVE_WAIT);
    await user.click(screen.getByRole('button', { name: 'Let draft saves work' }));
    await openPublish(user);
    const alert = within(publishDialog()).getByRole('alert');
    expect(alert).toHaveTextContent(NOT_SAVED_COPY);
    expect(dialogPublish()).toBeDisabled();

    // act
    await user.click(within(alert).getByRole('button', { name: 'Try again now' }));

    // assert
    await waitFor(() => expect(within(publishDialog()).queryByRole('alert')).not.toBeInTheDocument(), SAVE_WAIT);
    expect(dialogPublish()).toBeEnabled();
    expect(within(publishDialog()).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
  });

  it('says Publishing… while the publish is under way, then confirms it and opens the program page', async () => {
    // arrange
    const user = renderAtScope();
    await openPublish(user);

    // act
    await user.click(dialogPublish());

    // assert
    expect(dialogPublish()).toHaveTextContent('Publishing…');
    expect(dialogPublish()).toBeDisabled();
    expect(dialogPublish()).toHaveAttribute('aria-busy', 'true');
    expect(await screen.findByText('Program page')).toBeInTheDocument();
    expect(await screen.findByText('Version 1 published')).toBeInTheDocument();
  });

  it('says publishing did not go through above anything else and lets her try again', async () => {
    // arrange
    const user = renderAtScope('&pwrite=fails');
    await openPublish(user);

    // act
    await user.click(dialogPublish());

    // assert
    const alert = await within(publishDialog()).findByRole('alert');
    expect(alert).toHaveTextContent('Publishing didn’t go through. Your draft is unchanged, so try again.');
    expect(alert.compareDocumentPosition(within(publishDialog()).getByRole('heading', { name: 'Worth a look' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialogPublish()).toBeEnabled();
    expect(dialogPublish()).toHaveTextContent(/^Publish anyway$/);
  });

  it('shows what the server refused under an outcome sentence and keeps Publish unavailable until she closes it', async () => {
    // arrange
    const user = renderAtScope('&pwrite=refuses-publish');
    await openPublish(user);

    // act
    await user.click(dialogPublish());

    // assert
    const sheet = publishDialog();
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Version 1 wasn’t published. Your draft is unchanged.');
    const list = within(sheet).getByRole('list', { name: 'Before you can publish' });
    expect(within(list).getByRole('button', { name: /^Foundation block 1 has an empty cardio day before the next check-in form/ })).toHaveAccessibleName(
      'Foundation block 1 has an empty cardio day before the next check-in form Build that cardio day, or make it a session or a rest day.',
    );
    expect(within(list).getByText(/^Publishing opens on \d{1,2} [A-Z][a-z]+$/).closest('button')).toBeNull();
    expect(sheet).not.toHaveAccessibleDescription(PUBLISH_PROMISE);
    expect(dialogPublish()).toBeDisabled();
    expect(dialogPublish()).toHaveTextContent(/^Publish$/);
    expect(within(sheet).getByRole('heading', { name: 'Worth a look' })).toBeInTheDocument();
    expect(screen.queryByText('Program page')).not.toBeInTheDocument();
  });

  it('opens the block of a refusal the server returned and closes the dialog', async () => {
    // arrange
    const user = renderAtScope('&pwrite=refuses-publish');
    await openPublish(user);
    await user.click(dialogPublish());

    // act
    await user.click(await within(publishDialog()).findByRole('button', { name: /^Foundation block 1 has an empty cardio day/ }));

    // assert
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Foundation' })).toBeInTheDocument();
  });

  it('keeps reading Publish while a refusal is listed and her latest change is saved', async () => {
    // arrange
    const user = renderAtScope();
    await emptyFirstBlock(user);

    // act
    await openPublish(user);

    // assert
    expect(dialogPublish()).toHaveTextContent(/^Publish$/);
    expect(dialogPublish()).toBeDisabled();
    expect(dialogPublish()).not.toHaveAttribute('aria-busy');
    await screen.findByText('Saved', undefined, SAVE_WAIT);
    expect(dialogPublish()).toHaveTextContent(/^Publish$/);
    expect(dialogPublish()).toBeDisabled();
  });

  it('puts the not-saved alert above the refusals and keeps the list once trying again saves them', async () => {
    // arrange
    const user = renderAtScope('&pdraft=fails');
    await emptyFirstBlock(user);
    await screen.findByRole('alert', undefined, SAVE_WAIT);
    await user.click(screen.getByRole('button', { name: 'Let draft saves work' }));
    await openPublish(user);
    const sheet = publishDialog();
    const alert = within(sheet).getByRole('alert');
    const list = within(sheet).getByRole('list', { name: 'Before you can publish' });
    expect(alert).toHaveTextContent(NOT_SAVED_COPY);
    expect(alert.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialogPublish()).toHaveTextContent(/^Publish$/);
    expect(dialogPublish()).toBeDisabled();

    // act
    await user.click(within(alert).getByRole('button', { name: 'Try again now' }));

    // assert
    await waitFor(() => expect(within(sheet).queryByRole('alert')).not.toBeInTheDocument(), SAVE_WAIT);
    expect(within(sheet).getByRole('list', { name: 'Before you can publish' })).toBeInTheDocument();
    expect(dialogPublish()).toBeDisabled();
  });

  it('opens on Keep editing and gives focus back to the top bar’s Publish when she closes it', async () => {
    // arrange
    const user = renderAtScope();
    await openPublish(user);
    expect(within(publishDialog()).getByRole('button', { name: 'Keep editing' })).toHaveFocus();

    // act
    await user.keyboard('{Escape}');

    // assert
    expect(screen.queryByRole('dialog', { name: 'Publish version 1' })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toHaveFocus());
  });
});

describe('PublishDialog on a later draft', () => {
  const LATER = '&jstage=approved&pscope=new-version&jready=five-weeks-ago';
  const PLACE = 'Jane’s place in the plan';

  function main(): HTMLElement {
    return screen.getByRole('main', { hidden: true });
  }

  function blockRows(): HTMLElement[] {
    return within(within(main()).getByRole('list', { name: 'Blocks' })).getAllByRole('listitem');
  }

  it('lists where the draft would move her first in the review and restores it from there', async () => {
    // arrange
    const user = renderProgramEditor(`${LATER}&pseed=draft-off-place`);
    await user.click(screen.getByRole('button', { name: /to fix before publishing$/ }));
    const review = screen.getByRole('dialog', { name: 'Review the draft' });
    const sections = within(review).getAllByRole('heading', { level: 3 });
    expect(sections[0]).toHaveTextContent(PLACE);
    const place = within(review).getByRole('list', { name: PLACE });
    expect(within(place).getByText('Hypertrophy has started and is missing from this draft').closest('button')).toBeNull();
    expect(within(place).getByRole('button', { name: 'Foundation ended at 4 weeks. Its length cannot change.' })).toBeInTheDocument();
    expect(within(review).getByText('Puts back what Jane has already trained. Your other changes stay.')).toBeInTheDocument();

    // act
    await user.click(within(review).getByRole('button', { name: 'Restore started blocks' }));

    // assert
    expect(within(review).queryByRole('list', { name: PLACE })).not.toBeInTheDocument();
    expect(within(review).getByRole('heading', { level: 2, name: 'Review the draft' })).toHaveFocus();
    expect(await screen.findByText('Started blocks restored')).toBeInTheDocument();
  });

  it('restores the started blocks from the publish dialog and makes Publish available', async () => {
    // arrange
    const user = renderProgramEditor(`${LATER}&pseed=draft-off-place`);
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const sheet = publishDialog(2);
    expect(within(sheet).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent(PLACE);
    expect(within(sheet).getByRole('button', { name: 'Publish' })).toBeDisabled();

    // act
    await user.click(within(sheet).getByRole('button', { name: 'Restore started blocks' }));

    // assert
    expect(within(sheet).queryByRole('list', { name: PLACE })).not.toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Keep editing' })).toHaveFocus();
    expect(within(sheet).getByRole('button', { name: 'Saving…' })).toBeInTheDocument();
    await waitFor(() => expect(within(sheet).getByRole('button', { name: /^Publish( anyway)?$/ })).toBeEnabled(), SAVE_WAIT);
  });

  it('says inside the publish dialog that the started blocks are restored', async () => {
    // arrange
    const user = renderProgramEditor(`${LATER}&pseed=draft-off-place`);
    await user.click(screen.getByRole('button', { name: 'Publish' }));
    const sheet = publishDialog(2);

    // act
    await user.click(within(sheet).getByRole('button', { name: 'Restore started blocks' }));

    // assert
    await waitFor(() => expect(within(sheet).getAllByRole('status').some(region => region.textContent === 'Started blocks restored')).toBe(true));
  });

  it('shows the server’s place refusal and reads the builder on the day it answered', async () => {
    // arrange
    const user = renderProgramEditor(`${LATER}&pseed=versions-and-draft&pwrite=refuses-publish`);
    await user.click(within(rail()).getByRole('button', { name: /^Overview/ }));
    await user.click(within(blockRows()[2]).getByRole('button', { name: 'Remove block 3, Deload' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Remove/ }));
    await user.click(screen.getByRole('button', { name: 'Publish' }));

    const publish = await within(publishDialog(3)).findByRole('button', { name: /^Publish( anyway)?$/ }, SAVE_WAIT);
    await waitFor(() => expect(publish).toBeEnabled(), SAVE_WAIT);

    // act
    await user.click(publish);

    // assert
    const sheet = publishDialog(3);
    const alert = await within(sheet).findByRole('alert');
    expect(alert).toHaveTextContent('Version 3 wasn’t published. Your draft is unchanged.');
    const place = within(sheet).getByRole('list', { name: PLACE });
    expect(alert.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(place).getByText('Deload has started and is missing from this draft')).toBeInTheDocument();
    const hiddenRail = screen.getByRole('navigation', { name: 'Program sections', hidden: true });
    expect(within(hiddenRail).getByRole('button', { name: /^2 Hypertrophy ended /, hidden: true })).toBeInTheDocument();
    const rows = within(within(main()).getByRole('list', { name: 'Blocks', hidden: true })).getAllByRole('listitem', { hidden: true });
    expect(within(rows[1]).queryByRole('combobox', { hidden: true })).not.toBeInTheDocument();
  });
});
