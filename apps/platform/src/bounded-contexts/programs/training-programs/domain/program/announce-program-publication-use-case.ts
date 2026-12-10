import type { ClientContactPort } from "./client-contact-port";
import type { ProgramBellPort } from "./program-bell-port";
import type { ProgramIncidentsPort } from "./program-incidents-port";
import type { ProgramNotificationsPort } from "./program-notifications-port";
import type { ProgramPublicationOrder } from "./program-publication-order";

export type ProgramPublicationAnnouncement = {
  clientId: string;
  programId: string;
  versionNumber: number;
  publishedAt: Date;
};

type AnnounceProgramPublicationUseCaseOptions = {
  clientContactPort: ClientContactPort;
  programNotificationsPort: ProgramNotificationsPort;
  programBellPort: ProgramBellPort;
  programIncidentsPort: ProgramIncidentsPort;
};

const FIRST_VERSION = 1;

export class AnnounceProgramPublicationUseCase {
  constructor(
    private readonly options: AnnounceProgramPublicationUseCaseOptions,
  ) {}

  async execute(announcement: ProgramPublicationAnnouncement): Promise<void> {
    await Promise.all([
      this.sendEmail(announcement),
      this.recordBellItem(announcement),
    ]);
  }

  private async sendEmail(
    announcement: ProgramPublicationAnnouncement,
  ): Promise<void> {
    const {
      clientContactPort,
      programNotificationsPort,
      programIncidentsPort,
    } = this.options;

    try {
      const client = await clientContactPort.contactOf(announcement.clientId);

      if (!client) {
        programIncidentsPort.programPublicationEmailFailed({
          ...this.identifiersOf(announcement),
          failure: "no-contact",
        });

        return;
      }

      const delivery = await programNotificationsPort.programPublished({
        client,
        programId: announcement.programId,
        versionNumber: announcement.versionNumber,
        publication: this.publicationOf(announcement),
        publishedAt: announcement.publishedAt,
      });

      if (delivery !== "sent") {
        programIncidentsPort.programPublicationEmailFailed({
          ...this.identifiersOf(announcement),
          failure: delivery,
        });
      }
    } catch (cause) {
      programIncidentsPort.programPublicationEmailFailed({
        ...this.identifiersOf(announcement),
        failure: "threw",
        cause,
      });
    }
  }

  private async recordBellItem(
    announcement: ProgramPublicationAnnouncement,
  ): Promise<void> {
    const { programBellPort, programIncidentsPort } = this.options;

    try {
      await programBellPort.programPublished({
        ...this.identifiersOf(announcement),
        publication: this.publicationOf(announcement),
        at: announcement.publishedAt,
      });
    } catch (cause) {
      programIncidentsPort.programPublicationBellFailed({
        ...this.identifiersOf(announcement),
        failure: "threw",
        cause,
      });
    }
  }

  private identifiersOf({
    clientId,
    programId,
    versionNumber,
  }: ProgramPublicationAnnouncement) {
    return { clientId, programId, versionNumber };
  }

  private publicationOf({
    versionNumber,
  }: ProgramPublicationAnnouncement): ProgramPublicationOrder {
    return versionNumber === FIRST_VERSION ? "first" : "later";
  }
}
