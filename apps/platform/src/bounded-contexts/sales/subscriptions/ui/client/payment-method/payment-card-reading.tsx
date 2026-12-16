import { cn, VALUE_CLASS } from "~/shared/design-system/lib";
import { CardBrandMark } from "~/shared/design-system/primitives";

import type { ClientSettings } from "~/bounded-contexts/sales/subscriptions/public/client-subscription";

import {
  cardBrandLabel,
  cardExpiryLine,
  cardNumberSpoken,
  maskedCardNumber,
  NO_PAYMENT_METHOD_LINE,
} from "./payment-method-copy";

export function PaymentCardReading({ card }: { card: ClientSettings["card"] }) {
  if (!card) {
    return <span>{NO_PAYMENT_METHOD_LINE}</span>;
  }

  return (
    <span className="mt-2 flex items-center gap-3">
      <CardBrandMark brand={card.brand} />
      <span className="grid min-w-0">
        <span className={cn("flex items-baseline gap-2", VALUE_CLASS)}>
          <span className="font-semibold">{cardBrandLabel(card.brand)}</span>{" "}
          <span className="tabular-nums">
            <span aria-hidden="true">{maskedCardNumber(card.lastFour)}</span>
            <span className="sr-only">{cardNumberSpoken(card.lastFour)}</span>
          </span>
        </span>{" "}
        <span className="tabular-nums">{cardExpiryLine(card)}</span>
      </span>
    </span>
  );
}
