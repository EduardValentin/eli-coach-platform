import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, type ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  ResponsiveSheetDialog,
  SheetDialogBody,
  SheetDialogFooter,
  SheetDialogHeader,
} from './ResponsiveSheetDialog';

beforeAll(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

describe('ResponsiveSheetDialog', () => {
  it('closes on Escape and offers its close control by default', async () => {
    // arrange
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <ResponsiveSheetDialog onOpenChange={onOpenChange} open title="Log a set">
        <p>Reps and weight</p>
      </ResponsiveSheetDialog>,
    );
    const closeControl = screen.queryByRole('button', { name: 'Close' });

    // act
    await user.keyboard('{Escape}');

    // assert
    expect(closeControl).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('stays open on Escape and offers no close control while dismissal is locked', async () => {
    // arrange
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <ResponsiveSheetDialog dismissal="locked" onOpenChange={onOpenChange} open title="Log a set">
        <p>Reps and weight</p>
      </ResponsiveSheetDialog>,
    );

    // act
    await user.keyboard('{Escape}');

    // assert
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Log a set' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });
});

describe('ResponsiveSheetDialog width', () => {
  it('fits a centred dialog to its content when the form asks to fit', () => {
    // arrange
    // act
    render(
      <ResponsiveSheetDialog onOpenChange={() => {}} open title="Book your review call" width="fit">
        <p>Open times</p>
      </ResponsiveSheetDialog>,
    );

    // assert
    expect(screen.getByRole('dialog', { name: 'Book your review call' })).toHaveClass('sm:w-fit');
  });

  it('keeps the full dialog width by default', () => {
    // arrange
    // act
    render(
      <ResponsiveSheetDialog onOpenChange={() => {}} open title="Add measurements">
        <p>Fields</p>
      </ResponsiveSheetDialog>,
    );

    // assert
    expect(screen.getByRole('dialog', { name: 'Add measurements' })).not.toHaveClass('sm:w-fit');
  });
});

function renderInSheet(header: ReactNode) {
  return render(
    <ResponsiveSheetDialog onOpenChange={() => {}} open title="Request a check-in" description="Pick a time">
      {header}
    </ResponsiveSheetDialog>,
  );
}

describe('SheetDialogHeader', () => {
  it('names and describes the sheet once, through its visible title and description', () => {
    // arrange
    // act
    renderInSheet(<SheetDialogHeader title="Request a check-in" description="Pick a time" />);

    // assert
    const dialog = screen.getByRole('dialog', { name: 'Request a check-in' });
    expect(dialog).toHaveAccessibleDescription('Pick a time');
    expect(screen.getAllByRole('heading')).toEqual([
      screen.getByRole('heading', { level: 2, name: 'Request a check-in' }),
    ]);
    expect(screen.getAllByText('Pick a time')).toHaveLength(1);
  });

  it('leaves the sheet undescribed when its header has no description', () => {
    // arrange
    // act
    renderInSheet(<SheetDialogHeader title="Add a block" />);

    // assert
    expect(screen.getByRole('dialog', { name: 'Add a block' })).not.toHaveAttribute('aria-describedby');
  });

  it('hands its title to a caller that focuses it, reachable by script but not by Tab and without an outline', () => {
    // arrange
    const titleRef = createRef<HTMLHeadingElement>();

    // act
    renderInSheet(<SheetDialogHeader title="Request a check-in" titleRef={titleRef} />);

    // assert
    const title = screen.getByRole('heading', { name: 'Request a check-in' });
    expect(titleRef.current).toBe(title);
    expect(title).toHaveAttribute('tabindex', '-1');
    expect(title).toHaveClass('outline-none');
  });

  it('draws its rule in the faint stroke when the sheet asks for it', () => {
    // arrange
    // act
    renderInSheet(<SheetDialogHeader rule="faint" title="Request a check-in" />);

    // assert
    const band = screen.getByRole('heading', { name: 'Request a check-in' }).parentElement;
    expect(band).toHaveClass('border-b', 'border-stroke-faint');
    expect(band).not.toHaveClass('border-border-subtle');
  });
});

describe('SheetDialogFooter', () => {
  it('pins its content under the body on the base surface above a subtle rule by default', () => {
    // arrange
    // act
    render(
      <SheetDialogFooter>
        <button type="button">Book</button>
      </SheetDialogFooter>,
    );

    // assert
    expect(screen.getByRole('button', { name: 'Book' }).parentElement).toHaveClass(
      'shrink-0',
      'border-t',
      'border-border-subtle',
      'bg-surface-base',
      'px-5',
      'py-3',
      'md:px-8',
      'md:py-4',
    );
  });

  it('draws its rule in the faint stroke when the sheet asks for it', () => {
    // arrange
    // act
    render(
      <SheetDialogFooter rule="faint">
        <button type="button">Request</button>
      </SheetDialogFooter>,
    );

    // assert
    const footer = screen.getByRole('button', { name: 'Request' }).parentElement;
    expect(footer).toHaveClass('border-t', 'border-stroke-faint');
    expect(footer).not.toHaveClass('border-border-subtle');
  });

  it('draws no rule under a header when the sheet has no body, so one hairline parts them', () => {
    // arrange
    // act
    render(
      <ResponsiveSheetDialog onOpenChange={() => {}} open title="Publish version 1">
        <SheetDialogHeader title="Publish version 1" />
        <SheetDialogFooter>
          <button type="button">Publish</button>
        </SheetDialogFooter>
      </ResponsiveSheetDialog>,
    );

    // assert
    const footer = screen.getByRole('button', { name: 'Publish' }).parentElement;
    expect(footer).not.toHaveClass('border-t');
    expect(screen.getByRole('heading', { name: 'Publish version 1' }).parentElement).toHaveClass('border-b');
  });

  it('keeps its rule under a body in the same sheet', () => {
    // arrange
    // act
    render(
      <ResponsiveSheetDialog onOpenChange={() => {}} open title="Publish version 1">
        <SheetDialogHeader title="Publish version 1" />
        <SheetDialogBody>
          <p>Before you can publish</p>
        </SheetDialogBody>
        <SheetDialogFooter>
          <button type="button">Publish</button>
        </SheetDialogFooter>
      </ResponsiveSheetDialog>,
    );

    // assert
    expect(screen.getByRole('button', { name: 'Publish' }).parentElement).toHaveClass('border-t', 'border-border-subtle');
  });
});
