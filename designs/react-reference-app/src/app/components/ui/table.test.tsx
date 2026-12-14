import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableLayout,
} from './table';

const COLUMNS = ['Email', 'Promo', 'Signed up', 'Status'];

function renderLedger(layout?: TableLayout) {
  render(
    <Table layout={layout}>
      <TableHeader>
        <TableRow>
          {COLUMNS.map((column) => (
            <TableHead key={column}>{column}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell stackArea="primary">ana.popescu@example.com</TableCell>
          <TableCell stackArea="meta">Launch waitlist</TableCell>
          <TableCell stackArea="meta">Dec 12, 2026</TableCell>
          <TableCell stackArea="aside">Reduced price</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
}

function renderWithUnplacedCell() {
  render(
    <Table layout="stack-below-md">
      <TableBody>
        <TableRow>
          <TableCell colSpan={4}>No promo sign-ups yet</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
}

function cellWithText(text: string) {
  return screen.getByText(text, { exact: false, selector: 'td' });
}

describe('Table', () => {
  it('keeps the default table free of roles and stack hooks', () => {
    // arrange
    // act
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell stackArea="primary">ana.popescu@example.com</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    // assert
    const table = screen.getByRole('table');
    expect(table).not.toHaveAttribute('role');
    expect(table).not.toHaveAttribute('data-layout');
    const cell = cellWithText('ana.popescu@example.com');
    expect(cell).not.toHaveAttribute('role');
    expect(cell).not.toHaveAttribute('data-stack-area');
    expect(cell).not.toHaveClass('max-md:p-0');
    expect(document.querySelector('[data-slot="table-stack-separator"]')).toBeNull();
  });

  it('reads as a table of column headers, rows and cells while stacked', () => {
    // arrange
    // act
    renderLedger('stack-below-md');

    // assert
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('data-layout', 'stack-below-md');
    expect(table).toHaveAttribute('role', 'table');
    const parts = [
      ...screen.getAllByRole('rowgroup'),
      ...screen.getAllByRole('row'),
      ...screen.getAllByRole('columnheader'),
      ...screen.getAllByRole('cell'),
    ];
    expect(screen.getAllByRole('rowgroup')).toHaveLength(2);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getAllByRole('columnheader').map((head) => head.textContent)).toEqual(COLUMNS);
    expect(screen.getAllByRole('cell')).toHaveLength(4);
    parts.forEach((part) => expect(part).toHaveAttribute('role'));
  });

  it('hides the header row from sight but not from screen readers below md', () => {
    // arrange
    // act
    renderLedger('stack-below-md');

    // assert
    expect(document.querySelector('thead')).toHaveClass('max-md:sr-only');
    COLUMNS.forEach((column) =>
      expect(screen.getByRole('columnheader', { name: column })).toBeInTheDocument(),
    );
  });

  it('places each cell in its stack area', () => {
    // arrange
    // act
    renderLedger('stack-below-md');

    // assert
    expect(
      screen.getAllByRole('cell').map((cell) => cell.getAttribute('data-stack-area')),
    ).toEqual(['primary', 'meta', 'meta', 'aside']);
  });

  it('counts a cell with no stackArea as full', () => {
    // arrange
    // act
    renderWithUnplacedCell();

    // assert
    const cell = screen.getByRole('cell');
    expect(cell).toHaveAttribute('data-stack-area', 'full');
    expect(cell).toHaveClass('max-md:basis-full', 'max-md:p-0');
  });

  it('draws a separator before a meta cell that assistive technology does not read', () => {
    // arrange
    // act
    renderLedger('stack-below-md');

    // assert
    const [primary, promo, date, aside] = screen.getAllByRole('cell');
    [promo, date].forEach((meta) => {
      const separator = meta.firstElementChild;
      expect(separator?.tagName).toBe('SPAN');
      expect(separator).toHaveAttribute('aria-hidden', 'true');
      expect(separator?.textContent).toBe(' · ');
    });
    [primary, aside].forEach((cell) =>
      expect(cell.querySelector('[data-slot="table-stack-separator"]')).toBeNull(),
    );
  });

  it('lets a long primary text break and keeps the aside whole', () => {
    // arrange
    // act
    renderLedger('stack-below-md');

    // assert
    const [primary, , , aside] = screen.getAllByRole('cell');
    expect(primary).toHaveClass('max-md:break-all', 'max-md:min-w-0');
    expect(aside).toHaveClass('max-md:flex-none', 'max-md:whitespace-nowrap');
  });
});
