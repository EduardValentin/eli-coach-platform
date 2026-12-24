import type { ScheduledWorkRunsPort } from "~/bounded-contexts/operations/scheduled-work/domain/scheduled-work-run";
import type { ScheduledWorkRunsFacade } from "~/bounded-contexts/operations/public/scheduled-work-runs-facade";

export class ScheduledWorkRunsFacadeAdapter implements ScheduledWorkRunsFacade {
  constructor(private readonly scheduledWorkRunsPort: ScheduledWorkRunsPort) {}

  async started(
    run: Parameters<ScheduledWorkRunsFacade["started"]>[0],
  ): Promise<void> {
    await this.scheduledWorkRunsPort.started({ ...run, at: new Date(run.at) });
  }

  async finished(
    run: Parameters<ScheduledWorkRunsFacade["finished"]>[0],
  ): Promise<void> {
    await this.scheduledWorkRunsPort.finished({ ...run, at: new Date(run.at) });
  }
}
