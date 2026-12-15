import { TicketX } from 'lucide-react';
import { DeadEndPanel } from '../ErrorPage';

export function PromoSignupsUnavailable() {
  return (
    <div className="w-full" data-parity-root="PromoSignupsUnavailable">
      <DeadEndPanel
        icon={TicketX}
        title="Promo sign-ups unavailable"
        description="Your promo sign-ups could not be loaded. Try again in a moment."
      />
    </div>
  );
}
