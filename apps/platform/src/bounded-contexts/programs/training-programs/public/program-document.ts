import type {
  ClientIdentity,
  LibraryExercise,
  ProgramLanguage,
} from "~/bounded-contexts/programs/training-programs/domain/program";
import type {
  ProgramReadingView,
  PublishedPlanView,
} from "~/bounded-contexts/programs/training-programs/public/program-page";

import { documentWordingOf } from "~/bounded-contexts/programs/training-programs/public/document-wording";

export type ProgramDocumentContent = {
  plan: PublishedPlanView;
  reading: ProgramReadingView;
  changeNote: string;
  clientName: string;
  clientFirstName: string;
  /** The app's public address with its base path and no trailing slash, e.g. "https://evoa.example/eli-coach-platform". */
  appAddress: string;
};

export type CoachProgramDocumentView =
  | {
      state: "document";
      client: ClientIdentity;
      document: ProgramDocumentContent;
    }
  | {
      state: "draft";
      client: ClientIdentity;
      coachingEnded: boolean;
      versionNumber: number;
    }
  | { state: "unavailable"; client: ClientIdentity };

export type OwnProgramDocumentView =
  | { state: "document"; document: ProgramDocumentContent }
  | { state: "awaiting" }
  | { state: "unavailable" };

export type OwnExerciseView =
  | { state: "not-found" }
  | {
      state: "exercise";
      exercise: LibraryExercise;
      cues: string[];
      swaps: LibraryExercise[];
    };

const VERSION_IN_ADDRESS = /^[1-9]\d{0,5}$/;

/** A version in an address: digits only, no leading zero, at most six. Anything else is null. */
export function versionNumberOf(text: string | undefined): number | null {
  return text !== undefined && VERSION_IN_ADDRESS.test(text)
    ? Number(text)
    : null;
}

/** The coach's title for the version, else the client's first name on the standard title. */
export function documentTitleOf(
  storedTitle: string,
  clientFirstName: string,
  language: ProgramLanguage,
): string {
  const title = storedTitle.trim();
  if (title !== "") return title;
  const wording = documentWordingOf(language).title;

  return clientFirstName.trim() === ""
    ? wording.standard
    : wording.standardFor(clientFirstName.trim());
}

const DOCUMENT_PAGE_FALLBACK_TITLE = "Program document | Evoa";

/** The document page's title: the version's title and number, else the page's name when there is no document. */
export function documentPageTitleOf(
  document: ProgramDocumentContent | null,
): string {
  if (!document) return DOCUMENT_PAGE_FALLBACK_TITLE;
  const { language } = document.reading;
  const title = documentTitleOf(
    document.reading.content.header.title,
    document.clientFirstName,
    language,
  );
  const version = documentWordingOf(language).title.version(
    document.plan.versionNumber,
  );

  return `${title} · ${version} | Evoa`;
}
