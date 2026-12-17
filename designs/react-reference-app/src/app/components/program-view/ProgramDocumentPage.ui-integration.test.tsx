import { act, fireEvent, render as renderUi, screen } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seededProgramView } from '../../../test/programFixtures';
import { AppProvider } from '../../context/AppContext';
import { PRINT_START_WAIT_MS } from '../../utils/printRequest';
import { ProgramDocumentPage } from './ProgramDocumentPage';

const PRINT_NOTICE = 'The print dialog didn’t open. Copy the link and open it in Safari to print. Safari may ask you to sign in.';
const COPIED_MS = 4000;
const PRINT_NAME = 'Print or save as PDF';

function Providers({ children }: { children: ReactNode }) {
  return (
    <MemoryRouter>
      <AppProvider>{children}</AppProvider>
    </MemoryRouter>
  );
}

function render(ui: ReactElement) {
  return renderUi(ui, { wrapper: Providers });
}

function renderPage() {
  const view = seededProgramView({ seed: 'published', dayOne: new Date(2026, 8, 14), today: new Date(2026, 8, 22), clientName: 'Ana Pop' });
  return render(<ProgramDocumentPage view={view} backTo="/portal/program" backLabel="Program" />);
}

function installedIosApp() {
  Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
}

function printOpens() {
  return vi.spyOn(window, 'print').mockImplementation(() => {
    window.dispatchEvent(new Event('beforeprint'));
  });
}

function printDoesNothing() {
  return vi.spyOn(window, 'print').mockImplementation(() => {});
}

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

function press(name: string) {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
}

async function waitForPrintToStart() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(PRINT_START_WAIT_MS);
  });
}

async function pressPrint() {
  press(PRINT_NAME);
  await waitForPrintToStart();
}

async function pressCopyLink() {
  await act(async () => {
    press('Copy link');
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'standalone');
  Reflect.deleteProperty(navigator, 'clipboard');
  window.history.replaceState(null, '', '/');
});

describe('ProgramDocumentPage print action', () => {
  it('opens the print dialog and shows no notice in a browser tab', async () => {
    // arrange
    const print = printOpens();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(print).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows no notice outside the installed iOS app even when no print is reported', async () => {
    // arrange
    printDoesNothing();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says the dialog did not open, once, in the app installed on an iPhone or iPad Home Screen', async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    renderPage();

    // act
    press(PRINT_NAME);
    press(PRINT_NAME);
    await waitForPrintToStart();

    // assert
    expect(print).toHaveBeenCalledTimes(1);
    const alerts = screen.getAllByRole('alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent(PRINT_NOTICE);
  });

  it('keeps focus on the print button when the notice appears', async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    renderPage();

    // act
    await pressPrint();

    // assert
    expect(screen.getByRole('button', { name: PRINT_NAME })).toHaveFocus();
  });

  it('removes the notice when a later use opens the dialog', async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    renderPage();
    await pressPrint();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });

    // act
    await pressPrint();

    // assert
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('copies the page address, reads Copied for four seconds and announces Link copied', async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    let copiedText = '';
    stubClipboard(async text => {
      copiedText = text;
    });
    renderPage();
    await pressPrint();

    // act
    await pressCopyLink();

    // assert
    expect(copiedText).toBe(window.location.href);
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Link copied');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(COPIED_MS);
    });
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it.each(['refuses', 'has none'])('shows the address to copy by hand when the browser %s the clipboard', async clipboard => {
    // arrange
    installedIosApp();
    printDoesNothing();
    if (clipboard === 'refuses') stubClipboard(() => Promise.reject(new Error('refused')));
    else Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    renderPage();
    await pressPrint();

    // act
    await pressCopyLink();

    // assert
    expect(screen.getByText('Copy this address:', { exact: false })).toHaveTextContent(`Copy this address: ${window.location.href}`);
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
  });

  it('goes back to Copy link when a later copy is refused, showing the address to copy by hand', async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();
    await pressCopyLink();
    stubClipboard(() => Promise.reject(new Error('refused')));

    // act
    await act(async () => {
      press('Copied');
    });

    // assert
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByText('Copy this address:', { exact: false })).toHaveTextContent(`Copy this address: ${window.location.href}`);
  });

  it('starts at Copy link when the notice comes back after being copied and removed', async () => {
    // arrange
    installedIosApp();
    const print = printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();
    await pressCopyLink();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });
    await pressPrint();
    print.mockImplementation(() => {});

    // act
    await pressPrint();

    // assert
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the Copied announcement outside the alert', async () => {
    // arrange
    installedIosApp();
    printDoesNothing();
    stubClipboard(async () => {});
    renderPage();
    await pressPrint();

    // act
    await pressCopyLink();

    // assert
    expect(screen.getByRole('alert')).not.toContainElement(screen.getByRole('status'));
  });

  it('lets the print button work again after window.print throws', async () => {
    // arrange
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      throw new Error('print failed');
    });
    renderPage();
    await pressPrint();
    print.mockImplementation(() => {
      window.dispatchEvent(new Event('beforeprint'));
    });

    // act
    await pressPrint();

    // assert
    expect(print).toHaveBeenCalledTimes(2);
  });

  it('shows the notice without calling print when the Dev Toggle says the dialog does not open', async () => {
    // arrange
    window.history.replaceState(null, '', '/?pprint=does-not-open');
    const print = printDoesNothing();
    renderPage();

    // act
    press(PRINT_NAME);

    // assert
    expect(screen.getByRole('alert')).toHaveTextContent(PRINT_NOTICE);
    expect(print).not.toHaveBeenCalled();
  });
});
