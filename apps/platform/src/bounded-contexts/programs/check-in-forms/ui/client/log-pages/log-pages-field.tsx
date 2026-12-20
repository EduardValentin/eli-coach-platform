import {
  cardVariants,
  FieldError,
  FieldHint,
  FileDropzone,
  LabelSuffix,
  Legend,
} from "~/shared/design-system/primitives";
import { cn, describedByOf } from "~/shared/design-system/lib";
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";

import {
  ACCEPTED_ATTACHMENT_TYPES,
  type AttachmentRefusal,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";

import { CHECK_IN_FORM_COPY } from "../check-in-form-copy";
import {
  roomIn,
  type LogPage,
  type LogPageEvent,
  type LogPageList,
} from "./log-page-list";
import { LogPageRow } from "./log-page-row";
import type { LogPages } from "./use-log-pages";

export type LogPagesFieldHandle = { focusProblem: () => void };

type LogPagesFieldProps = {
  logPages: LogPages;
  problem: string | null;
  disabled: boolean;
  ref: Ref<LogPagesFieldHandle>;
};

type FocusAfterLeave = { key: string | null };

type Announcement = { text: string; count: number };

const COPY = CHECK_IN_FORM_COPY.logPages;

const ACCEPTED_TYPES = ACCEPTED_ATTACHMENT_TYPES.join(",");

const CLOSED_FORM_REFUSALS: readonly AttachmentRefusal[] = [
  "already-sent",
  "no-program",
  "coaching-ended",
];

const HALFWAY = 0.5;

function sentenceOf(event: LogPageEvent): string {
  switch (event.kind) {
    case "uploading":
      return COPY.announce.uploading(event.name);
    case "added":
      return COPY.announce.added(event.name);
    case "failed":
      return COPY.announce.failed(event.name);
    case "not-removed":
      return COPY.announce.notRemoved(event.name);
    case "refused": {
      const said = COPY.announce.refused(event.name);

      return event.refusal ? `${said} ${COPY.refusals[event.refusal]}` : said;
    }
  }
}

/** A trailing no-break space on every other one, so an outcome said twice still changes the live region. */
function spokenOf(announcement: Announcement): string {
  return announcement.count % 2 === 1
    ? `${announcement.text}\u00A0`
    : announcement.text;
}

function formIsClosed(list: LogPageList): boolean {
  return list.pages.some(
    (page) =>
      page.state === "refused" &&
      page.refusal !== null &&
      CLOSED_FORM_REFUSALS.includes(page.refusal),
  );
}

function neighbourOf(pages: readonly LogPage[], key: string): FocusAfterLeave {
  const index = pages.findIndex((page) => page.key === key);
  const neighbour = pages[index + 1] ?? pages[index - 1];

  return { key: neighbour?.key ?? null };
}

export function LogPagesField({
  disabled,
  logPages,
  problem,
  ref,
}: LogPagesFieldProps) {
  const captionId = useId();
  const hintId = useId();
  const problemId = useId();
  const { list, uploadFraction } = logPages;
  const picker = useRef<HTMLInputElement>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterLeave = useRef<FocusAfterLeave | null>(null);
  const [problemFocusRequests, setProblemFocusRequests] = useState(0);
  const [announcement, setAnnouncement] = useState<Announcement>({
    text: "",
    count: 0,
  });
  const halfwayTold = useRef<string | null>(null);
  const full = roomIn(list) === 0;
  const uploadingPage = list.pages.find((page) => page.state === "uploading");

  const announce = useCallback((text: string) => {
    setAnnouncement((previous) => ({ text, count: previous.count + 1 }));
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      focusProblem: () => setProblemFocusRequests((requests) => requests + 1),
    }),
    [],
  );

  useEffect(() => {
    if (problemFocusRequests > 0) {
      document.getElementById(problemId)?.focus();
    }
  }, [problemFocusRequests, problemId]);

  useEffect(() => {
    if (list.events.length > 0) {
      announce(list.events.map(sentenceOf).join(" "));
    }
  }, [announce, list.events]);

  useEffect(() => {
    if (
      !uploadingPage ||
      uploadFraction < HALFWAY ||
      halfwayTold.current === uploadingPage.key
    ) {
      return;
    }
    halfwayTold.current = uploadingPage.key;
    announce(COPY.announce.halfway(uploadingPage.name));
  }, [announce, uploadFraction, uploadingPage]);

  useEffect(() => {
    const target = focusAfterLeave.current;
    if (!target) return;

    focusAfterLeave.current = null;
    const button = target.key ? removeButtons.current.get(target.key) : null;
    (button ?? picker.current)?.focus();
  }, [list.pages]);

  const leave = (key: string) => {
    focusAfterLeave.current = neighbourOf(list.pages, key);
    logPages.leave(key);
  };

  const retry = (key: string) => {
    logPages.retry(key);
    removeButtons.current.get(key)?.focus();
  };

  const removeRefFor = (key: string) => (button: HTMLButtonElement | null) => {
    if (button) {
      removeButtons.current.set(key, button);
      return;
    }
    removeButtons.current.delete(key);
  };

  return (
    <fieldset
      aria-describedby={describedByOf(hintId, problem ? problemId : undefined)}
      className={cn(cardVariants({ variant: "inset" }), "min-w-0")}
    >
      <Legend className="float-left mb-4 w-full" id={captionId}>
        {COPY.caption} <LabelSuffix>{COPY.optional}</LabelSuffix>
      </Legend>
      <div className="clear-both grid gap-4">
        <FieldHint id={hintId}>{COPY.hint}</FieldHint>

        <FileDropzone
          accept={ACCEPTED_TYPES}
          disabled={disabled || full || formIsClosed(list)}
          hint={full ? COPY.full : COPY.limits}
          multiple
          onFilesChosen={logPages.add}
          prompt={COPY.prompt}
          ref={picker}
        />

        {list.pages.length > 0 && (
          <ul aria-labelledby={captionId} className="grid gap-4">
            {list.pages.map((page) => (
              <LogPageRow
                key={page.key}
                disabled={disabled}
                onLeave={leave}
                onRemovalFailed={logPages.failRemoval}
                onRemovalStarted={logPages.startRemoval}
                onRetry={retry}
                page={page}
                removeRef={removeRefFor(page.key)}
                uploadFraction={uploadFraction}
              />
            ))}
          </ul>
        )}

        <FieldError id={problemId} message={problem} tabIndex={-1} />

        <p className="sr-only" role="status">
          {spokenOf(announcement)}
        </p>
      </div>
    </fieldset>
  );
}
