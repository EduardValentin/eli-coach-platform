export type Requester = {
  role: "CLIENT" | "COACH";
  authSubjectId: string;
};

export interface AttachmentIncidentsPort {
  attachmentAccessRefused(incident: {
    requesterRole: Requester["role"];
    attachmentId: string;
  }): void;
}
