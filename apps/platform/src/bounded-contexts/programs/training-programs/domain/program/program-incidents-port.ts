type ClientIncident = {
  clientId: string;
  error: unknown;
};

export interface ProgramIncidentsPort {
  programStartFailed(incident: ClientIncident): void;
  paidCoachingNotSettled(incident: ClientIncident): void;
}
