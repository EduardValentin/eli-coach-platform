type ClientFailure = {
  clientId: string;
  error: unknown;
};

export type ProgramPublicationFailure =
  "threw" | "rejected" | "unconfirmed" | "no-contact";

type ProgramPublicationIncident = {
  clientId: string;
  programId: string;
  versionNumber: number;
  failure: ProgramPublicationFailure;
  cause?: unknown;
};

export interface ProgramIncidentsPort {
  programStartFailed(incident: ClientFailure): void;
  paidCoachingNotSettled(incident: ClientFailure): void;
  programPublicationEmailFailed(incident: ProgramPublicationIncident): void;
  programPublicationBellFailed(incident: ProgramPublicationIncident): void;
}
