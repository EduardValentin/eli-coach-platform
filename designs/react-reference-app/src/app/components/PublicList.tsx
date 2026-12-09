import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from './ui/utils';

export interface PublicListItem {
  leadIn?: string;
  text: string;
}

interface PublicListProps {
  items: readonly PublicListItem[];
  marker: 'tick' | 'number';
  columns?: 'one' | 'two';
  tone?: 'primary' | 'secondary';
}

export function PublicList({ items, marker, columns = 'one', tone = 'primary' }: PublicListProps) {
  if (items.length === 0) return null;

  const List = marker === 'number' ? 'ol' : 'ul';

  return (
    <List
      role="list"
      data-parity="public-list"
      className={cn('grid grid-cols-1 gap-x-10', {
        'md:grid-cols-2': columns === 'two',
      })}
    >
      {items.map(({ leadIn, text }, index) => (
        <li
          key={`${leadIn ?? ''}${text}`}
          className="flex items-start gap-4 border-t border-border-subtle py-5"
        >
          <span
            aria-hidden="true"
            data-parity={`list-marker-${index + 1}`}
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full text-base font-bold tabular-nums',
              {
                '-mt-px': !leadIn,
                'bg-brand-surface text-brand': tone === 'primary',
                'bg-brand-secondary-surface text-brand-secondary': tone === 'secondary',
              },
            )}
          >
            {marker === 'number' ? index + 1 : <Check size={16} strokeWidth={2.5} />}
          </span>
          {leadIn ? (
            <span className="min-w-0">
              <strong className="block text-lg/7 font-semibold text-foreground">{leadIn}</strong>
              <span className="mt-1 block text-base leading-relaxed text-copy-muted">{text}</span>
            </span>
          ) : (
            <span className="min-w-0 text-base/[26px] text-foreground">{text}</span>
          )}
        </li>
      ))}
    </List>
  );
}

interface PublicListHeadingProps {
  level: 'h2' | 'h3' | 'h4';
  children: ReactNode;
}

export function PublicListHeading({ level, children }: PublicListHeadingProps) {
  const Heading = level;

  return <Heading className="text-xl md:text-2xl font-serif font-medium text-foreground mb-4">{children}</Heading>;
}
