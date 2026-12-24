import { CalendarDay } from "~/bounded-contexts/programs/check-in-forms/domain/check-in-form";
import type {
  ClientClock,
  ClientMomentsPort,
} from "~/bounded-contexts/programs/check-in-forms/domain/client-moments-port";
import type { ClientLookupFacade } from "~/bounded-contexts/clients/public/client-lookup-facade";
import { canonicalZoneOf } from "~/bounded-contexts/programs/check-in-forms/public/own-check-in-form";
import { instantToWallClock } from "~/shared/clock/wall-clock";

export class ClientsClientMomentsAdapter implements ClientMomentsPort {
  constructor(
    private readonly clientLookupFacade: Pick<ClientLookupFacade, "reachOf">,
  ) {}

  async clockOf(clientId: string): Promise<ClientClock | null> {
    const reach = await this.clientLookupFacade.reachOf(clientId);
    if (reach === null) {
      return null;
    }

    const zone = canonicalZoneOf(reach.timeZone);

    return {
      read(instant) {
        const { year, month, day, hour } = instantToWallClock(instant, zone);

        return { day: CalendarDay.of(year, month, day), hour };
      },
    };
  }
}
