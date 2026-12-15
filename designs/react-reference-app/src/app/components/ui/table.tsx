'use client';

import * as React from 'react';

import { cn } from './utils';

export type TableLayout = 'default' | 'stack-below-md';
export type TableStackArea = 'primary' | 'aside' | 'meta' | 'full';

const TableLayoutContext = React.createContext<TableLayout>('default');

function useStacked() {
  return React.useContext(TableLayoutContext) === 'stack-below-md';
}

const STACK_AREA_CLASSES: Record<TableStackArea, string> = {
  primary: 'max-md:order-1 max-md:min-w-0 max-md:flex-1 max-md:break-all',
  aside: 'max-md:order-1 max-md:ml-3 max-md:flex-none max-md:whitespace-nowrap',
  meta: 'max-md:order-3 max-md:mt-0.5 max-md:text-sm max-md:text-text-secondary',
  full: 'max-md:order-4 max-md:basis-full',
};

function Table({
  className,
  layout = 'default',
  ...props
}: React.ComponentProps<'table'> & { layout?: TableLayout }) {
  const stacked = layout === 'stack-below-md';
  return (
    <TableLayoutContext.Provider value={layout}>
      <div
        data-slot="table-container"
        className="relative w-full overflow-x-auto"
      >
        <table
          data-slot="table"
          role={stacked ? 'table' : undefined}
          data-layout={stacked ? layout : undefined}
          className={cn(
            'w-full caption-bottom text-sm',
            { 'max-md:block': stacked },
            className,
          )}
          {...props}
        />
      </div>
    </TableLayoutContext.Provider>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  const stacked = useStacked();
  return (
    <thead
      data-slot="table-header"
      role={stacked ? 'rowgroup' : undefined}
      className={cn(
        '[&_tr]:bg-surface-quiet/50',
        { 'max-md:sr-only': stacked },
        className,
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  const stacked = useStacked();
  return (
    <tbody
      data-slot="table-body"
      role={stacked ? 'rowgroup' : undefined}
      className={cn(
        '[&_tr:last-child]:border-0',
        {
          "max-md:block max-md:[&>tr]:flex max-md:[&>tr]:flex-wrap max-md:[&>tr]:items-start max-md:[&>tr]:px-4 max-md:[&>tr]:py-3 max-md:[&>tr]:after:order-2 max-md:[&>tr]:after:basis-full max-md:[&>tr]:after:content-['']":
            stacked,
        },
        className,
      )}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        'bg-muted/50 border-t font-medium [&>tr]:last:border-b-0',
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  const stacked = useStacked();
  return (
    <tr
      data-slot="table-row"
      role={stacked ? 'row' : undefined}
      className={cn(
        'border-b border-border/50 transition-colors hover:bg-surface-quiet/50 data-[state=selected]:bg-surface-muted',
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  const stacked = useStacked();
  return (
    <th
      data-slot="table-head"
      role={stacked ? 'columnheader' : undefined}
      className={cn(
        'h-auto py-4 px-6 text-left align-middle text-label uppercase text-text-secondary whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className,
      )}
      {...props}
    />
  );
}

function TableCell({
  className,
  stackArea = 'full',
  children,
  ...props
}: React.ComponentProps<'td'> & { stackArea?: TableStackArea }) {
  const stacked = useStacked();
  return (
    <td
      data-slot="table-cell"
      role={stacked ? 'cell' : undefined}
      data-stack-area={stacked ? stackArea : undefined}
      className={cn(
        'py-4 px-6 align-middle [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        {
          [`max-md:block max-md:p-0 ${STACK_AREA_CLASSES[stackArea]}`]: stacked,
        },
        className,
      )}
      {...props}
    >
      {stacked && stackArea === 'meta' && (
        <span
          aria-hidden="true"
          data-slot="table-stack-separator"
          className="hidden whitespace-pre max-md:[[data-stack-area=meta]~[data-stack-area=meta]>&]:inline"
        >
          {' · '}
        </span>
      )}
      {children}
    </td>
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('text-muted-foreground mt-4 text-sm', className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
