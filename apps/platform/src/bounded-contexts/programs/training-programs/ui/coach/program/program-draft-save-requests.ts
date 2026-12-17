import { appUrl } from "~/shared/http/base-path";
import { programDraftSavePath } from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  programDraftRefusalSchema,
  programDraftSavedAnswerSchema,
} from "~/bounded-contexts/programs/training-programs/public/program-draft";
import type {
  ClientLevel,
  GuideTexts,
  ProgramContent,
  ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";

export type ProgramDraftSaveRequest = {
  content: ProgramContent;
  guideTexts: GuideTexts;
  changeNote: string;
  level: ClientLevel;
  language: ProgramLanguage;
  updatedAt: string;
};

export type DraftSaveAnswer =
  | { status: "saved"; updatedAt: string }
  | { status: "changed-elsewhere" }
  | { status: "not-saved" };

const NOT_SAVED: DraftSaveAnswer = { status: "not-saved" };

async function answerOf(response: Response): Promise<DraftSaveAnswer> {
  const body: unknown = await response.json().catch(() => null);
  const saved = programDraftSavedAnswerSchema.safeParse(body);
  if (response.ok && saved.success) return saved.data;

  return programDraftRefusalSchema.safeParse(body).success &&
    response.status === 409
    ? { status: "changed-elsewhere" }
    : NOT_SAVED;
}

const savesUnderWay = new Map<string, Promise<DraftSaveAnswer>>();

// A save sent as the builder closes can still be on its way when the builder
// opens again; until it lands, the server holds the older draft.
export async function draftSaveLanded(clientId: string): Promise<void> {
  await savesUnderWay.get(clientId);
}

// A save the server refuses as a conflict means a newer draft exists, so the
// builder can only reload; a redirect (a signed-out session) is a failed save.
async function sendDraftSave(
  clientId: string,
  request: ProgramDraftSaveRequest,
): Promise<DraftSaveAnswer> {
  try {
    const response = await fetch(appUrl(programDraftSavePath(clientId)), {
      body: JSON.stringify(request),
      headers: { "Content-Type": "application/json" },
      method: "PUT",
      redirect: "manual",
    });

    return await answerOf(response);
  } catch {
    return NOT_SAVED;
  }
}

export async function saveProgramDraft(
  clientId: string,
  request: ProgramDraftSaveRequest,
): Promise<DraftSaveAnswer> {
  const answer = sendDraftSave(clientId, request);
  savesUnderWay.set(clientId, answer);

  try {
    return await answer;
  } finally {
    if (savesUnderWay.get(clientId) === answer) savesUnderWay.delete(clientId);
  }
}
