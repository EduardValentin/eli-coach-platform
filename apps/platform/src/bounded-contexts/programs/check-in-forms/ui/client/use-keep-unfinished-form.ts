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
  stop: () => void;
  refuse: (refusal: Refusal) => void;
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

  const refuse = useCallback((next: Refusal) => {
    if (refused.current) return;

    refused.current = true;
    sync.current?.stop();
    setRefusal(next);
  }, []);

  useEffect(() => {
    const started = new UnfinishedFormSync({
      keep: keepUnfinishedForm,
      onState: setState,
      onRefused: refuse,
    });
    sync.current = started;

    return () => {
      started.leave();
      sync.current = null;
    };
  }, [refuse]);

  const changed = useCallback(
    (answers: CheckInFormDraft) => {
      if (refused.current) return;

      sync.current?.changed({ sendId, answers });
    },
    [sendId],
  );

  const stop = useCallback(() => sync.current?.stop(), []);

  return { state, refusal, changed, stop, refuse };
}
