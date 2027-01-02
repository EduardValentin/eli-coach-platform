import { describe, expect, it, vi } from "vitest";

import { AnnounceProgramPublicationUseCase } from "./announce-program-publication-use-case";
import type { ProgramNoticeDelivery } from "./program-notifications-port";

const PUBLISHED_AT = new Date("2026-12-04T12:00:00.000Z");
const ANA = { firstName: "Ana", email: "ana@example.com" };

const announcementOf = (versionNumber: number) => ({
  clientId: "client-1",
  programId: "program-1",
  versionNumber,
  publishedAt: PUBLISHED_AT,
});

type Arrangement = {
  contact?: typeof ANA | null;
  email?: () => Promise<ProgramNoticeDelivery>;
  bell?: () => Promise<void>;
};

function announce({
  contact = ANA,
  email = async () => "sent",
  bell = async () => undefined,
}: Arrangement = {}) {
  const emailed = vi.fn(email);
  const belled = vi.fn(bell);
  const emailFailed = vi.fn();
  const bellFailed = vi.fn();
  const announceProgramPublicationUseCase =
    new AnnounceProgramPublicationUseCase({
      clientContactPort: { contactOf: async () => contact },
      programNotificationsPort: { programPublished: emailed },
      programBellPort: { programPublished: belled },
      programIncidentsPort: {
        programStartFailed: vi.fn(),
        paidCoachingNotSettled: vi.fn(),
        programPublicationEmailFailed: emailFailed,
        programPublicationBellFailed: bellFailed,
        programPublished: vi.fn(),
        publicationWarningsNotCounted: vi.fn(),
        draftSaved: vi.fn(),
        draftSaveRefused: vi.fn(),
        recipeSwapped: vi.fn(),
        recipeSwapUndone: vi.fn(),
        ownFormulaSaved: vi.fn(),
        ownFormulaDeleted: vi.fn(),
        ownFormulaCreationFailed: vi.fn(),
        ownFormulaEditFailed: vi.fn(),
        ownFormulaDeletionFailed: vi.fn(),
      },
    });

  return {
    announceProgramPublicationUseCase,
    emailed,
    belled,
    emailFailed,
    bellFailed,
  };
}

describe("AnnounceProgramPublicationUseCase", () => {
  it("tells her the program is ready when version 1 is published", async () => {
    // arrange
    const { announceProgramPublicationUseCase, emailed, belled } = announce();

    // act
    await announceProgramPublicationUseCase.execute(announcementOf(1));

    // assert
    expect(emailed).toHaveBeenCalledWith({
      client: ANA,
      programId: "program-1",
      versionNumber: 1,
      publication: "first",
      publishedAt: PUBLISHED_AT,
    });
    expect(belled).toHaveBeenCalledWith({
      clientId: "client-1",
      programId: "program-1",
      versionNumber: 1,
      publication: "first",
      at: PUBLISHED_AT,
    });
  });

  it.each([2, 5])(
    "tells her the program was updated when version %i is published",
    async (versionNumber) => {
      // arrange
      const { announceProgramPublicationUseCase, emailed, belled } = announce();

      // act
      await announceProgramPublicationUseCase.execute(
        announcementOf(versionNumber),
      );

      // assert
      expect(emailed).toHaveBeenCalledWith(
        expect.objectContaining({ versionNumber, publication: "later" }),
      );
      expect(belled).toHaveBeenCalledWith(
        expect.objectContaining({ versionNumber, publication: "later" }),
      );
    },
  );

  it("still records the bell item when the email throws", async () => {
    // arrange
    const cause = new Error("provider down");
    const { announceProgramPublicationUseCase, belled, emailFailed } = announce(
      {
        email: async () => {
          throw cause;
        },
      },
    );

    // act
    await announceProgramPublicationUseCase.execute(announcementOf(1));

    // assert
    expect(emailFailed).toHaveBeenCalledOnce();
    expect(emailFailed).toHaveBeenCalledWith({
      clientId: "client-1",
      programId: "program-1",
      versionNumber: 1,
      failure: "threw",
      cause,
    });
    expect(belled).toHaveBeenCalledOnce();
  });

  it.each(["rejected", "unconfirmed"] as const)(
    "reports an email the provider answered as %s",
    async (delivery) => {
      // arrange
      const { announceProgramPublicationUseCase, belled, emailFailed } =
        announce({ email: async () => delivery });

      // act
      await announceProgramPublicationUseCase.execute(announcementOf(1));

      // assert
      expect(emailFailed).toHaveBeenCalledOnce();
      expect(emailFailed).toHaveBeenCalledWith(
        expect.objectContaining({ failure: delivery }),
      );
      expect(belled).toHaveBeenCalledOnce();
    },
  );

  it("still sends the email when the bell cannot be recorded", async () => {
    // arrange
    const cause = new Error("bell table down");
    const { announceProgramPublicationUseCase, emailed, bellFailed } = announce(
      {
        bell: async () => {
          throw cause;
        },
      },
    );

    // act
    await announceProgramPublicationUseCase.execute(announcementOf(1));

    // assert
    expect(bellFailed).toHaveBeenCalledOnce();
    expect(bellFailed).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: "client-1",
        failure: "threw",
        cause,
      }),
    );
    expect(emailed).toHaveBeenCalledOnce();
  });

  it("reports a client with no contact and still records the bell item", async () => {
    // arrange
    const { announceProgramPublicationUseCase, emailed, belled, emailFailed } =
      announce({ contact: null });

    // act
    await announceProgramPublicationUseCase.execute(announcementOf(1));

    // assert
    expect(emailed).not.toHaveBeenCalled();
    expect(emailFailed).toHaveBeenCalledOnce();
    expect(emailFailed).toHaveBeenCalledWith({
      clientId: "client-1",
      programId: "program-1",
      versionNumber: 1,
      failure: "no-contact",
    });
    expect(belled).toHaveBeenCalledOnce();
  });

  it("attempts both even when both fail", async () => {
    // arrange
    const { announceProgramPublicationUseCase, emailFailed, bellFailed } =
      announce({
        email: async () => {
          throw new Error("provider down");
        },
        bell: async () => {
          throw new Error("bell table down");
        },
      });

    // act
    const announcing = announceProgramPublicationUseCase.execute(
      announcementOf(1),
    );

    // assert
    await expect(announcing).resolves.toBeUndefined();
    expect(emailFailed).toHaveBeenCalledOnce();
    expect(bellFailed).toHaveBeenCalledOnce();
  });
});
