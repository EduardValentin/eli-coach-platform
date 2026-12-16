import { ConfirmationReadings } from "~/shared/design-system/layout";
import { LABEL_CLASS } from "~/shared/design-system/lib";
import {
  formatStoreAmount,
  type StoreCurrency,
} from "~/bounded-contexts/sales/store/public/store-currency";

import { FreeTag } from "./free-tag";
import { Price } from "./price";

export type StoreOrderLine = {
  amountMinorUnits: number | null;
  title: string;
};

export function StoreOrderSummary(props: {
  className?: string;
  currency: StoreCurrency;
  lines: readonly StoreOrderLine[];
}) {
  const totalMinorUnits = props.lines.reduce(
    (total, line) => total + (line.amountMinorUnits ?? 0),
    0,
  );

  return (
    <ConfirmationReadings className={props.className}>
      {props.lines.map((line, index) => (
        <div
          className="flex items-baseline justify-between gap-4"
          key={`${index}-${line.title}`}
        >
          <dt className="min-w-0 text-text-primary">{line.title}</dt>
          <dd className="shrink-0">
            {line.amountMinorUnits === null ? (
              <FreeTag size="sm" />
            ) : (
              <Price size="sm">
                {formatStoreAmount(line.amountMinorUnits, props.currency)}
              </Price>
            )}
          </dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 border-t border-border-subtle pt-3">
        <dt className={LABEL_CLASS}>Total</dt>
        <dd>
          <Price size="md">
            {formatStoreAmount(totalMinorUnits, props.currency)}
          </Price>
        </dd>
      </div>
    </ConfirmationReadings>
  );
}
