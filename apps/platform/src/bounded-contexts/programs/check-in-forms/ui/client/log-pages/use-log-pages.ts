import { useUploadState, type UploadState } from "~/shared/http";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { useFetcher, useSubmit } from "react-router";

import { attachmentUploadProgress } from "~/bounded-contexts/programs/check-in-forms/public/attachment-upload-progress";
import {
  ATTACHMENT_UPLOAD_PARTS,
  attachmentAddedSchema,
  attachmentRefusedSchema,
  type AttachmentRefusal,
} from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-attachments";
import {
  CHECK_IN_FORMS_API_PATHS,
  checkInFormAttachmentPath,
} from "~/bounded-contexts/programs/check-in-forms/public/paths";
import type { KeptFileView } from "~/bounded-contexts/programs/check-in-forms/public/unfinished-check-in-form";

import type { Refusal } from "../unfinished-form-sync";

import {
  logPageListOf,
  logPageListReducer,
  mayBeStored,
  nextToUpload,
  type LogPage,
  type LogPageList,
  type LogPageUploadOutcome,
} from "./log-page-list";

export type LogPages = {
  list: LogPageList;
  uploadFraction: number;
  add: (files: File[]) => void;
  retry: (key: string) => void;
  leave: (key: string) => void;
  startRemoval: (key: string) => void;
  failRemoval: (key: string) => void;
  markGone: (attachmentIds: readonly string[]) => void;
};

const UPLOAD_FAILED: LogPageUploadOutcome = { status: "failed" };

const CLOSED_FORM_REFUSALS: Partial<Record<AttachmentRefusal, Refusal>> = {
  "already-sent": "already-sent",
  "no-program": "unavailable",
  "coaching-ended": "unavailable",
};

function uploadOutcomeOf(answer: unknown): LogPageUploadOutcome {
  const added = attachmentAddedSchema.safeParse(answer);
  if (added.success) {
    return { status: "added", attachment: added.data.attachment };
  }

  const refused = attachmentRefusedSchema.safeParse(answer);

  return refused.success
    ? { status: "refused", refusal: refused.data.refusal }
    : UPLOAD_FAILED;
}

function fractionOf(upload: UploadState): number {
  if (upload.state === "sending") return upload.fraction;

  return upload.state === "preparing" ? 1 : 0;
}

function uploadBodyOf(upload: {
  file: File;
  attachmentId: string;
  sendId: string;
}): FormData {
  const body = new FormData();
  body.append(ATTACHMENT_UPLOAD_PARTS.file, upload.file);
  body.append(ATTACHMENT_UPLOAD_PARTS.attachmentId, upload.attachmentId);
  body.append(ATTACHMENT_UPLOAD_PARTS.sendId, upload.sendId);

  return body;
}

export function useLogPages({
  kept,
  onRefused,
  sendId,
}: {
  sendId: string;
  kept: readonly KeptFileView[];
  onRefused: (refusal: Refusal) => void;
}): LogPages {
  const [list, dispatch] = useReducer(logPageListReducer, kept, logPageListOf);
  const { data, reset, state, submit } = useFetcher<unknown>();
  const submitRemoval = useSubmit();
  const upload = useUploadState(attachmentUploadProgress, state);
  const uploading = useRef<{ key: string; dataBefore: unknown } | null>(null);
  const next = nextToUpload(list);

  useEffect(() => {
    if (state !== "idle") return;

    const current = uploading.current;
    if (current !== null) {
      if (data === current.dataBefore) return;

      uploading.current = null;
      const outcome = uploadOutcomeOf(data);
      dispatch({ type: "upload-settled", key: current.key, outcome });
      const closed =
        outcome.status === "refused" && CLOSED_FORM_REFUSALS[outcome.refusal];
      if (closed) onRefused(closed);
      return;
    }
    if (!next?.file) return;

    uploading.current = { key: next.key, dataBefore: data };
    dispatch({ type: "upload-started", key: next.key });
    const body = uploadBodyOf({
      file: next.file,
      attachmentId: next.attachmentId,
      sendId,
    });
    void submit(body, {
      action: CHECK_IN_FORMS_API_PATHS.attachments,
      defaultShouldRevalidate: false,
      encType: "multipart/form-data",
      method: "post",
    });
  }, [data, next, onRefused, sendId, state, submit]);

  const add = useCallback((files: File[]) => {
    dispatch({
      type: "picked",
      picks: files.map((file) => ({
        key: crypto.randomUUID(),
        attachmentId: crypto.randomUUID(),
        file,
      })),
    });
  }, []);

  const retry = useCallback((key: string) => {
    dispatch({ type: "retried", key });
  }, []);

  const leave = useCallback(
    (key: string) => {
      if (uploading.current?.key === key) {
        reset();
        uploading.current = null;
      }
      const leaving = list.pages.find((page) => page.key === key);
      // The server may have recorded it all the same; asking it to remove that frees the place.
      if (leaving && mayBeStored(leaving)) {
        void submitRemoval(null, {
          action: checkInFormAttachmentPath(leaving.attachmentId),
          defaultShouldRevalidate: false,
          fetcherKey: `left-${leaving.attachmentId}`,
          method: "delete",
          navigate: false,
        });
      }
      dispatch({ type: "left", key });
    },
    [list.pages, reset, submitRemoval],
  );

  const startRemoval = useCallback((key: string) => {
    dispatch({ type: "removal-started", key });
  }, []);

  const failRemoval = useCallback((key: string) => {
    dispatch({ type: "removal-failed", key });
  }, []);

  const markGone = useCallback((attachmentIds: readonly string[]) => {
    dispatch({ type: "gone", attachmentIds });
  }, []);

  return {
    list,
    uploadFraction: fractionOf(upload),
    add,
    retry,
    leave,
    startRemoval,
    failRemoval,
    markGone,
  };
}
