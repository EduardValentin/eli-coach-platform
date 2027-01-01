import type { APIRequestContext } from "@playwright/test";
import type { z } from "zod";

import type { ProgramContent } from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  programDraftSavePath,
  programPublicationPath,
  programSetupPath,
  programVersionStartPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";
import type { programSetupRequestSchema } from "~/bounded-contexts/programs/training-programs/public/program-setup";

import { answerOf, type ApiAnswer } from "./api-answers";

export type ProgramSetup = z.infer<typeof programSetupRequestSchema>;

export type ProgramDraftSave = {
  content: ProgramContent;
  guideTexts: Record<string, string>;
  changeNote: string;
  level: string;
  language: string;
  updatedAt: string;
};

export type ProgramPublication = { updatedAt: string; timeZone: string };

export const PREFILLED_PROGRAM_SETUP: ProgramSetup = {
  goal: "Lose fat",
  level: "beginner",
  trainingDays: 3,
  sessionMinutes: 60,
  language: "en",
  dailySteps: 6000,
  splitShape: "full-body",
  equipment: ["Full gym", "Dumbbells"],
};

const SAVED = 200;
const REDIRECTS = [302, 303];
const BODY_EXCERPT_LENGTH = 500;

function refusal(what: string, answer: ApiAnswer): Error {
  const body = JSON.stringify(answer.body).slice(0, BODY_EXCERPT_LENGTH);

  return new Error(`${what} answered ${answer.status}: ${body}.`);
}

export class ProgramRequests {
  constructor(private readonly request: APIRequestContext) {}

  async start(clientId: string, setup: ProgramSetup): Promise<ApiAnswer> {
    return answerOf(
      await this.request.post(programSetupPath(clientId), {
        data: setup,
        maxRedirects: 0,
      }),
    );
  }

  async startAccepted(clientId: string, setup: ProgramSetup): Promise<void> {
    const answer = await this.start(clientId, setup);

    if (!REDIRECTS.includes(answer.status)) {
      throw refusal("Starting the program", answer);
    }
  }

  async saveDraft(
    clientId: string,
    draft: ProgramDraftSave,
  ): Promise<ApiAnswer> {
    return answerOf(
      await this.request.put(programDraftSavePath(clientId), { data: draft }),
    );
  }

  async saveDraftAccepted(
    clientId: string,
    draft: ProgramDraftSave,
  ): Promise<string> {
    const answer = await this.saveDraft(clientId, draft);

    if (answer.status !== SAVED) {
      throw refusal("Saving the program draft", answer);
    }

    return (answer.body as { updatedAt: string }).updatedAt;
  }

  async startVersion(clientId: string): Promise<ApiAnswer> {
    return answerOf(await this.request.post(programVersionStartPath(clientId)));
  }

  async startVersionAccepted(clientId: string): Promise<void> {
    const answer = await this.startVersion(clientId);

    if (answer.status !== SAVED) {
      throw refusal("Starting the next version", answer);
    }
  }

  async publish(
    clientId: string,
    publication: ProgramPublication,
  ): Promise<ApiAnswer> {
    return answerOf(
      await this.request.post(programPublicationPath(clientId), {
        data: publication,
      }),
    );
  }

  async publishAccepted(
    clientId: string,
    publication: ProgramPublication,
  ): Promise<void> {
    const answer = await this.publish(clientId, publication);

    if (answer.status !== SAVED) {
      throw refusal("Publishing the program", answer);
    }
  }
}
