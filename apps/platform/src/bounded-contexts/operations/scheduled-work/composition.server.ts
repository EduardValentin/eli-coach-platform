import { ScheduledWorkRunsFacadeAdapter } from "~/bounded-contexts/operations/scheduled-work/adapters/inbound/facades/scheduled-work-runs-facade-adapter.server";
import { PostgresScheduledWorkRunsRepository } from "~/bounded-contexts/operations/scheduled-work/adapters/outbound/persistence/postgres-scheduled-work-runs-repository.server";
import type { ScheduledWorkRunsFacade } from "~/bounded-contexts/operations/public/scheduled-work-runs-facade";
import type { DatabaseClient } from "~/shared/database";

type ScheduledWorkFacadesComposition = {
  facades: { scheduledWorkRunsFacade: ScheduledWorkRunsFacade };
};

export function composeScheduledWorkFacades(handles: {
  database: DatabaseClient;
}): ScheduledWorkFacadesComposition {
  return {
    facades: {
      scheduledWorkRunsFacade: new ScheduledWorkRunsFacadeAdapter(
        new PostgresScheduledWorkRunsRepository(handles.database),
      ),
    },
  };
}
