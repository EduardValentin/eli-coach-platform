import type { ProgramPublicationOrder } from "./program-publication-order";

export type ProgramPublishedNotice = {
  client: { firstName: string; email: string };
  programId: string;
  versionNumber: number;
  publication: ProgramPublicationOrder;
  publishedAt: Date;
};

export type ProgramNoticeDelivery = "sent" | "rejected" | "unconfirmed";

export interface ProgramNotificationsPort {
  programPublished(
    notice: ProgramPublishedNotice,
  ): Promise<ProgramNoticeDelivery>;
}
