import { cn } from "~/shared/design-system/lib";
import { appUrl } from "~/shared/http/base-path";

import { DocumentEditingProvider } from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/document-editing";
import {
  DOCUMENT_SHEET_WIDTH_CLASS,
  ProgramDocument,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-document/program-document";

import { draftDocumentReadingOf } from "./draft-document-reading";
import { sectionHash } from "./editor-section";
import { EndedReasonStrip } from "./ended-reason-strip";
import { libraryHrefOf } from "./exercise-library-link";
import { TextEditingProvider } from "./text-editing";
import type { BuilderState, DraftView } from "./use-builder-state";

const SHEET_CLASS = cn(
  "mx-auto w-full overflow-clip border border-border-default bg-surface-base shadow-card",
  DOCUMENT_SHEET_WIDTH_CLASS,
);

const EXERCISE_HREF_OF = libraryHrefOf(appUrl);

type TextsWorkspaceProps = {
  builder: Pick<
    BuilderState,
    "draft" | "now" | "selected" | "standings" | "writeText" | "resetText"
  >;
  view: Pick<
    DraftView,
    | "versionNumber"
    | "dayOne"
    | "checkInWeekday"
    | "client"
    | "libraryExercises"
  >;
};

/** The selected section as the client's document prints it, with each of its texts written in place. */
export function TextsWorkspace({ builder, view }: TextsWorkspaceProps) {
  const reading = draftDocumentReadingOf(builder, view);
  const { draft, selected, standings } = builder;

  if (selected.kind === "plan") {
    return (
      <div className={SHEET_CLASS} key={sectionHash(selected)}>
        <TextEditingProvider
          client={view.client}
          onReset={builder.resetText}
          onWrite={builder.writeText}
          texts={draft}
          topLevel={2}
        >
          <ProgramDocument
            exerciseHrefOf={EXERCISE_HREF_OF}
            part={{ kind: "program-wide" }}
            reading={reading}
          />
        </TextEditingProvider>
      </div>
    );
  }

  const index = draft.content.plan.blocks.findIndex(
    (block) => block.id === selected.blockId,
  );
  const standing = standings?.places[index]?.standing;
  const document = (
    <ProgramDocument
      exerciseHrefOf={EXERCISE_HREF_OF}
      part={{ kind: "block", blockId: selected.blockId }}
      reading={reading}
    />
  );

  if (standings && standing?.status === "ended") {
    return (
      <div className={SHEET_CLASS} key={sectionHash(selected)}>
        <EndedReasonStrip
          firstName={standings.client.firstName}
          standing={standing}
        />
        <DocumentEditingProvider editing={null} topLevel={1}>
          {document}
        </DocumentEditingProvider>
      </div>
    );
  }

  return (
    <div className={SHEET_CLASS} key={sectionHash(selected)}>
      <TextEditingProvider
        client={view.client}
        onReset={builder.resetText}
        onWrite={builder.writeText}
        texts={draft}
        topLevel={1}
      >
        {document}
      </TextEditingProvider>
    </div>
  );
}
