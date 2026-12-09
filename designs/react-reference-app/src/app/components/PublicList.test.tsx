import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicList, PublicListHeading } from './PublicList';

const ITEMS = [{ text: 'First thing.' }, { text: 'Second thing.' }, { text: 'Third thing.' }];

describe('PublicList', () => {
  it('lists a tick list as a list with one item per entry and no numerals', () => {
    render(<PublicList items={ITEMS} marker="tick" />);

    const list = screen.getByRole('list');
    const items = within(list).getAllByRole('listitem');

    expect(list.tagName).toBe('UL');
    expect(items.map((item) => item.textContent)).toEqual(['First thing.', 'Second thing.', 'Third thing.']);
    expect(list.textContent).not.toMatch(/\d/);
  });

  it('lists a number list as an ordered list whose items start with 1, 2, 3', () => {
    render(<PublicList items={ITEMS} marker="number" />);

    const list = screen.getByRole('list');
    const items = within(list).getAllByRole('listitem');

    expect(list.tagName).toBe('OL');
    expect(items.map((item) => item.textContent)).toEqual([
      '1First thing.',
      '2Second thing.',
      '3Third thing.',
    ]);
  });

  it('shows a lead-in in bold before its sentence', () => {
    render(<PublicList items={[{ leadIn: 'Easy recipes.', text: 'Clear portions.' }]} marker="tick" />);

    const item = screen.getByRole('listitem');

    expect(item.querySelector('strong')).toHaveTextContent('Easy recipes.');
    expect(item).toHaveTextContent('Easy recipes.Clear portions.');
  });

  it('renders nothing when there are no items', () => {
    const { container } = render(<PublicList items={[]} marker="tick" />);

    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the marker out of the accessibility tree', () => {
    render(<PublicList items={ITEMS} marker="number" />);

    const marker = screen.getAllByRole('listitem')[0].querySelector('[data-parity="list-marker-1"]');

    expect(marker).toHaveAttribute('aria-hidden', 'true');
  });

  it('sets the two-column contract class from md', () => {
    render(<PublicList items={ITEMS} marker="tick" columns="two" />);

    expect(screen.getByRole('list')).toHaveClass('md:grid-cols-2');
  });

  it('uses the secondary tone on the marker', () => {
    render(<PublicList items={ITEMS} marker="tick" tone="secondary" />);

    const marker = screen.getAllByRole('listitem')[0].querySelector('[data-parity="list-marker-1"]');

    expect(marker).toHaveClass('bg-brand-secondary-surface', 'text-brand-secondary');
  });

  it('uses the primary tone on the marker by default', () => {
    render(<PublicList items={ITEMS} marker="tick" />);

    const marker = screen.getAllByRole('listitem')[0].querySelector('[data-parity="list-marker-1"]');

    expect(marker).toHaveClass('bg-brand-surface', 'text-brand');
  });
});

describe('PublicListHeading', () => {
  it('renders a heading at the level the caller names with its text', () => {
    render(<PublicListHeading level="h3">What you get</PublicListHeading>);

    expect(screen.getByRole('heading', { level: 3, name: 'What you get' })).toHaveClass(
      'text-xl',
      'md:text-2xl',
      'font-serif',
      'font-medium',
      'text-foreground',
      'mb-4',
    );
  });
});
