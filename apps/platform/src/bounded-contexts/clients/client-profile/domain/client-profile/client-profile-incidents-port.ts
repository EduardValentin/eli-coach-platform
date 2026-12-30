type ClientAllergensChangedIncident = {
  clientId: string;
};

export interface ClientProfileIncidentsPort {
  clientAllergensChanged(incident: ClientAllergensChangedIncident): void;
}
