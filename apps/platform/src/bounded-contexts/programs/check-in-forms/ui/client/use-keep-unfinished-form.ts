import { useCallback, useEffect, useRef, useState } from "react";

import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";

import { keepUnfinishedForm } from "./unfinished-form-save-requests";
import {
  UnfinishedFormSync,
  type Refusal,
  type SaveState,
} from "./unfinished-form-sync";

export type KeepingUnfinishedForm = {
  state: SaveState;
  refusal: Refusal | null;
  changed: (answers: CheckInFormDraft) => void;
  refuse: (refusal: Refusal) => void;
  sendStarted: () => void;
  sendUnanswered: () => void;
  sendNotTaken: () => void;
};

export function useKeepUnfinishedForm({
  sendId,
  startsSaved,
}: {
  sendId: string;
  startsSaved: boolean;
}): KeepingUnfinishedForm {
  const [state, setState] = useState<SaveState>(startsSaved ? "saved" : "idle");
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const sync = useRef<UnfinishedFormSync | null>(null);
  const refused = useRef(false);
  const sendUnsettled = useRef(false);
  const heldRefusal = useRef<Refusal | null>(null);

  const refuse = useCallback((next: Refusal) => {
    if (refused.current) return;

    refused.current = true;
    sync.current?.stop();
    setRefusal(next);
  }, []);

  const refuseSave = useCallback(
    (next: Refusal) => {
      // Her own send may be what the save collides with; its answer, or her next send, settles it.
      if (next === "already-sent" && sendUnsettled.current) {
        heldRefusal.current = next;
        setState("unsaved");
        return;
      }
      refuse(next);
    },
    [refuse],
  );

  useEffect(() => {
    const started = new UnfinishedFormSync({
      keep: keepUnfinishedForm,
      onState: setState,
      onRefused: refuseSave,
    });
    sync.current = started;

    return () => {
      started.leave();
      sync.current = null;
    };
  }, [refuseSave]);

  const changed = useCallback(
    (answers: CheckInFormDraft) => {
      if (refused.current) return;

      sync.current?.changed({ sendId, answers });
    },
    [sendId],
  );

  const sendStarted = useCallback(() => {
    sendUnsettled.current = true;
    sync.current?.stop();
  }, []);

  const sendUnanswered = useCallback(() => sync.current?.resume(), []);

  const sendNotTaken = useCallback(() => {
    sendUnsettled.current = false;
    const held = heldRefusal.current;
    heldRefusal.current = null;
    if (held === null) sync.current?.resume();
    else refuse(held);
  }, [refuse]);

  return {
    state,
    refusal,
    changed,
    refuse,
    sendStarted,
    sendUnanswered,
    sendNotTaken,
  };
}
