type ProgramStartFailedIncident = {
  clientId: string;
  error: unknown;
};

type ProgramPublicationIncident = {
  clientId: string;
  programId: string;
  versionNumber: number;
  cause: unknown;
};

export interface ProgramIncidentsPort {
  programStartFailed(incident: ProgramStartFailedIncident): void;
  programPublicationEmailFailed(incident: ProgramPublicationIncident): void;
  programPublicationBellFailed(incident: ProgramPublicationIncident): void;
}
