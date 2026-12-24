import type { Requester } from "./attachment-incidents-port";

export interface FormIncidentsPort {
  formAccessRefused(incident: {
    requesterRole: Requester["role"];
    formId: string;
  }): void;
  formOpeningNotRecorded(incident: { formId: string; error: unknown }): void;
}
