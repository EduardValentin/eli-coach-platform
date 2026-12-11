import type { ProgramIncidentsPort } from "~/bounded-contexts/programs/training-programs/domain/program";
import type { LoggerPort } from "~/shared/logging/logger-port.server";
import {
  errorClassOf,
  errorCodeOf,
} from "~/shared/logging/error-fields.server";

export class ProgramIncidentsAdapter implements ProgramIncidentsPort {
  constructor(private readonly loggerPort: LoggerPort) {}

  programStartFailed({
    clientId,
    error,
  }: Parameters<ProgramIncidentsPort["programStartFailed"]>[0]) {
    this.loggerPort.error("Program could not be started; nothing was saved.", {
      clientId,
      errorCategory: "program_start_failure",
      errorClass: errorClassOf(error),
      ...errorCodeOf(error),
    });
  }

  paidCoachingNotSettled({
    clientId,
    error,
  }: Parameters<ProgramIncidentsPort["paidCoachingNotSettled"]>[0]) {
    this.loggerPort.error(
      "Her renewal could not be settled after the publication; the program stays published.",
      {
        clientId,
        errorCategory: "program_paid_coaching_settlement_failure",
        errorClass: errorClassOf(error),
        ...errorCodeOf(error),
      },
    );
  }
}
