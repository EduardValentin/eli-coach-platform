import {
  ABSENT_VALUE,
  useCalendarDayTimeZone,
} from "~/shared/design-system/lib";
import {
  Avatar,
  buttonVariants,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableSort,
} from "~/shared/design-system/primitives";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";

import {
  bundleLengthLabel,
  clientFullName,
} from "~/bounded-contexts/clients/clients/public/clients";
import type { RosterClient } from "~/bounded-contexts/clients/clients/public/coach-clients";
import { coachClientPath } from "~/bounded-contexts/clients/clients/public/paths";
import { NeedsRefundBadge } from "~/bounded-contexts/clients/clients/ui/shared/needs-refund-badge";

import { ClientStatusBadge } from "./client-status-badge";
import {
  formatJoinDate,
  rowLinkLabel,
  type RosterSort,
  type RosterSortKey,
} from "./roster-listing";

const COLUMN_COUNT = 5;

const SORTABLE_COLUMNS: readonly { key: RosterSortKey; label: string }[] = [
  { key: "name", label: "Client" },
  { key: "status", label: "Status" },
  { key: "bundle", label: "Bundle / Plan" },
  { key: "joined", label: "Join date" },
];

type ClientsTableRow = RosterClient & { avatarSrc: string | undefined };

type ClientsTableProps = {
  clients: readonly ClientsTableRow[];
  emptyState: ReactNode;
  onSort: (key: RosterSortKey) => void;
  sort: RosterSort;
};

function tableSortFor(sort: RosterSort, key: RosterSortKey): TableSort {
  if (sort.key !== key) {
    return "none";
  }

  return sort.direction === "asc" ? "ascending" : "descending";
}

export function ClientsTable({
  clients,
  emptyState,
  onSort,
  sort,
}: ClientsTableProps) {
  const timeZone = useCalendarDayTimeZone();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          {SORTABLE_COLUMNS.map((column) => (
            <TableHead
              key={column.key}
              onSort={() => onSort(column.key)}
              sort={tableSortFor(sort, column.key)}
            >
              {column.label}
            </TableHead>
          ))}
          <TableHead>Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {clients.length === 0 ? (
          <TableRow>
            <TableCell className="p-0" colSpan={COLUMN_COUNT}>
              {emptyState}
            </TableCell>
          </TableRow>
        ) : (
          clients.map((client) => (
            <ClientRow
              client={client}
              key={client.clientId}
              timeZone={timeZone}
            />
          ))
        )}
      </TableBody>
    </Table>
  );
}

type ClientRowProps = {
  client: ClientsTableRow;
  timeZone: string;
};

function ClientRow({ client, timeZone }: ClientRowProps) {
  const navigate = useNavigate();
  const name = clientFullName(client);
  const detailPath = coachClientPath(client.clientId);
  const linkLabel = rowLinkLabel(client);

  return (
    <TableRow
      className="group cursor-pointer"
      onClick={() => void navigate(detailPath)}
    >
      <TableCell>
        <div className="flex items-center gap-3">
          <Avatar imageUrl={client.avatarSrc} name={name} tone="heading" />
          <div>
            <p className="text-sm font-semibold text-text-primary">{name}</p>
            <p className="mt-0.5 text-xs text-text-secondary">{client.email}</p>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <ClientStatusBadge status={client.status} />
          {client.needsRefund && <NeedsRefundBadge />}
        </div>
      </TableCell>
      <TableCell className="text-sm font-medium text-text-secondary">
        {client.bundleMonths === null
          ? ABSENT_VALUE
          : bundleLengthLabel(client.bundleMonths)}
      </TableCell>
      <TableCell className="text-sm text-text-secondary">
        {formatJoinDate(client.joinedAt, timeZone)}
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end">
          <Link
            aria-label={linkLabel}
            className={buttonVariants({
              className:
                "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
              size: "icon-xs",
              variant: "ghost-ink",
            })}
            onClick={(event) => event.stopPropagation()}
            title={linkLabel}
            to={detailPath}
          >
            <ArrowRight aria-hidden="true" size={14} />
          </Link>
        </div>
      </TableCell>
    </TableRow>
  );
}
