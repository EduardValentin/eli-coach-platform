import type { ClockPort } from "../clock-port";
import type { ClientCoachingPort } from "./client-coaching-port";
import type {
  ClientIdentity,
  ClientIdentityPort,
} from "./client-identity-port";
import type { CoachingEndedPort } from "./coaching-ended-port";
import type { LibraryExercise } from "./library-exercise";
import type { LibraryExercisesPort } from "./library-exercises-port";
import {
  Program,
  type NoProgramStanding,
  type PublishedPlan,
  type VersionListing,
} from "./program";
import type { ProgramContent } from "./program-content";
import type { GuideTexts } from "./program-texts";
import type { ProgramStorePort } from "./program-store-port";
import type { RecipeSwap } from "./recipe-swap";
import type { VersionNutrition } from "./version-nutrition";
import type { ClientLevel, ProgramLanguage } from "./vocabulary";

type ReadProgramPageCommand = { clientId: string; coachAccountId: string };

export type ProgramPageReading =
  | { status: "unknown-client" }
  | {
      status: "no-program";
      client: ClientIdentity;
      standing: NoProgramStanding;
    }
  | {
      status: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | {
      status: "published";
      client: ClientIdentity;
      coachingEnded: boolean;
      plan: PublishedPlan;
      content: ProgramContent;
      guideTexts: GuideTexts;
      level: ClientLevel;
      language: ProgramLanguage;
      libraryExercises: LibraryExercise[];
      now: Date;
      versions: VersionListing[];
      draftVersionNumber: number | null;
      nutrition: {
        versionNumber: number;
        nutrition: VersionNutrition;
        swaps: RecipeSwap[];
      }[];
    };

type ReadProgramPageUseCaseOptions = {
  clientIdentityPort: ClientIdentityPort;
  coachingEndedPort: CoachingEndedPort;
  clientCoachingPort: Pick<ClientCoachingPort, "find">;
  programStorePort: Pick<ProgramStorePort, "findByClientId">;
  libraryExercisesPort: LibraryExercisesPort;
  clockPort: ClockPort;
};

export class ReadProgramPageUseCase {
  constructor(private readonly options: ReadProgramPageUseCaseOptions) {}

  async execute({
    clientId,
    coachAccountId,
  }: ReadProgramPageCommand): Promise<ProgramPageReading> {
    const {
      clientIdentityPort,
      coachingEndedPort,
      clientCoachingPort,
      programStorePort,
    } = this.options;
    const client = await clientIdentityPort.find(clientId);

    if (!client) {
      return { status: "unknown-client" };
    }

    const eligibility = Program.eligibilityFor({
      client,
      coachingEnded: await coachingEndedPort.hasEnded(clientId),
      clientCoaching: await clientCoachingPort.find(clientId),
      program: await programStorePort.findByClientId(clientId),
    });

    if (eligibility.status !== "has-program") {
      return {
        status: "no-program",
        client,
        standing: Program.noProgramStandingOf(eligibility),
      };
    }

    return this.programReading(eligibility.program, {
      client,
      coachingEnded: eligibility.coachingEnded,
      coachAccountId,
    });
  }

  private async programReading(
    program: Program,
    her: {
      client: ClientIdentity;
      coachingEnded: boolean;
      coachAccountId: string;
    },
  ): Promise<ProgramPageReading> {
    const { libraryExercisesPort, clockPort } = this.options;
    const { client, coachingEnded, coachAccountId } = her;
    const reading = program.publishedReading();

    if (reading) {
      return {
        status: "published",
        client,
        coachingEnded,
        plan: reading.plan,
        content: reading.content,
        guideTexts: reading.guideTexts,
        level: program.level,
        language: program.language,
        libraryExercises: await libraryExercisesPort.listFor(coachAccountId),
        now: clockPort.now(),
        versions: program.versionListing(),
        draftVersionNumber: program.draft()?.versionNumber ?? null,
        nutrition: program
          .nutritionByVersion()
          .map((version) => ({ ...version, swaps: [] })),
      };
    }

    const draft = program.draft();

    if (!draft) {
      throw new Error("A program holds a draft or a published version.");
    }

    return {
      status: "draft",
      client,
      coachingEnded,
      versionNumber: draft.versionNumber,
    };
  }
}
