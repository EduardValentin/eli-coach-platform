import { useCalendarDayTimeZone } from "~/shared/design-system/lib";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/shared/design-system/primitives";
import type { ReactNode } from "react";

import type { PromoSignupRow } from "~/bounded-contexts/sales/waitlist/public/coach-promo-signups";

import { formatSignupDate } from "./promo-signup-listing";
import { PromoSignupStatusBadge } from "./promo-signup-status-badge";

const COLUMNS = ["Email", "Promo", "Signed up", "Status"];

type PromoSignupsTableProps = {
  signups: readonly PromoSignupRow[];
  emptyState: ReactNode;
};

export function PromoSignupsTable({
  emptyState,
  signups,
}: PromoSignupsTableProps) {
  const timeZone = useCalendarDayTimeZone();

  return (
    <Table layout="stack-below-md">
      <TableHeader>
        <TableRow>
          {COLUMNS.map((column) => (
            <TableHead key={column}>{column}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {signups.length === 0 ? (
          <TableRow>
            <TableCell
              className="p-0"
              colSpan={COLUMNS.length}
              stackArea="full"
            >
              {emptyState}
            </TableCell>
          </TableRow>
        ) : (
          signups.map((signup) => (
            <SignupRow key={signup.id} signup={signup} timeZone={timeZone} />
          ))
        )}
      </TableBody>
    </Table>
  );
}

type SignupRowProps = {
  signup: PromoSignupRow;
  timeZone: string;
};

function SignupRow({ signup, timeZone }: SignupRowProps) {
  return (
    <TableRow>
      <TableCell className="font-medium text-text-primary" stackArea="primary">
        {signup.email}
      </TableCell>
      <TableCell className="text-sm text-text-secondary" stackArea="meta">
        {signup.promo.name}
      </TableCell>
      <TableCell className="text-sm text-text-secondary" stackArea="meta">
        {formatSignupDate(signup.signedUpAt, timeZone)}
      </TableCell>
      <TableCell stackArea="aside">
        <PromoSignupStatusBadge status={signup.status} />
      </TableCell>
    </TableRow>
  );
}
