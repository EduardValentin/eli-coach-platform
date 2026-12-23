import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";

import type {
  KeepOutcome,
  keepUnfinishedForm,
} from "./unfinished-form-save-requests";

export type SaveState = "idle" | "saving" | "saved" | "unsaved";

export type Refusal = "already-sent" | "unavailable";

type KeepRequest = { sendId: string; answers: CheckInFormDraft };

type UnfinishedFormSyncOptions = {
  keep: typeof keepUnfinishedForm;
  onState: (state: SaveState) => void;
  onRefused: (refusal: Refusal) => void;
};

const SAVE_DEBOUNCE_MS = 400;

const SAVE_RETRY_INTERVAL_MS = 15_000;

export class UnfinishedFormSync {
  readonly #options: UnfinishedFormSyncOptions;
  #state: SaveState = "idle";
  #latest: KeepRequest | null = null;
  #unsent = false;
  #onNetwork = false;
  #sends = 0;
  #ignoredUpTo = 0;
  #sendOnLeaving: KeepRequest | null = null;
  #ended = false;
  #debounce: ReturnType<typeof setTimeout> | null = null;
  #retry: ReturnType<typeof setInterval> | null = null;
  readonly #retryNow = () => {
    if (!this.#onNetwork) this.#sendLatest();
  };

  constructor(options: UnfinishedFormSyncOptions) {
    this.#options = options;
  }

  changed(request: KeepRequest): void {
    if (this.#ended) return;

    this.#latest = request;
    this.#unsent = true;
    if (this.#state !== "unsaved") this.#changeState("saving");
    // While a failure is retried, only the retry sends: a save the server never accepts is not resent on every keystroke.
    if (this.#retry !== null) return;

    this.#cancelDebounce();
    this.#debounce = setTimeout(() => {
      this.#debounce = null;
      if (!this.#onNetwork) this.#sendLatest();
    }, SAVE_DEBOUNCE_MS);
  }

  resume(): void {
    if (this.#latest !== null) this.changed(this.#latest);
  }

  stop(): void {
    this.#cancelDebounce();
    this.#stopRetrying();
    this.#unsent = false;
    this.#ignoredUpTo = this.#sends;
  }

  leave(): void {
    if (this.#ended) return;

    const unsent = this.#unsent ? this.#latest : null;
    this.stop();
    this.#ended = true;
    if (unsent === null) return;

    // Two saves on the network at once could land out of order, so the last one waits for the one before it.
    if (this.#onNetwork) this.#sendOnLeaving = unsent;
    else this.#send(unsent, "while-leaving");
  }

  #sendLatest(): void {
    if (this.#latest !== null) this.#send(this.#latest, "now");
  }

  #send(request: KeepRequest, sending: "now" | "while-leaving"): void {
    this.#onNetwork = true;
    this.#sends += 1;
    const send = this.#sends;
    void this.#options
      .keep(request, sending)
      .catch((): KeepOutcome => "failed")
      .then((outcome) => {
        this.#onNetwork = false;
        if (this.#ended || send <= this.#ignoredUpTo) {
          this.#afterIgnoredAnswer();
          return;
        }

        this.#settle(request, outcome);
      });
  }

  #afterIgnoredAnswer(): void {
    const leaving = this.#sendOnLeaving;
    if (leaving !== null) {
      this.#sendOnLeaving = null;
      this.#send(leaving, "while-leaving");
      return;
    }

    const waiting = this.#debounce !== null || this.#retry !== null;
    if (!this.#ended && this.#unsent && !waiting) this.#sendLatest();
  }

  #settle(request: KeepRequest, outcome: KeepOutcome): void {
    switch (outcome) {
      case "kept":
        this.#kept(request);
        return;
      case "failed":
        this.#cancelDebounce();
        this.#changeState("unsaved");
        this.#startRetrying();
        return;
      case "already-sent":
      case "unavailable":
        this.stop();
        this.#ended = true;
        this.#options.onRefused(outcome);
        return;
    }
  }

  #kept(request: KeepRequest): void {
    if (request === this.#latest) this.#unsent = false;
    this.#stopRetrying();

    if (!this.#unsent) {
      this.#changeState("saved");
      return;
    }

    this.#changeState("saving");
    if (this.#debounce === null) this.#sendLatest();
  }

  #changeState(next: SaveState): void {
    if (next === this.#state) return;

    this.#state = next;
    this.#options.onState(next);
  }

  #cancelDebounce(): void {
    if (this.#debounce !== null) clearTimeout(this.#debounce);
    this.#debounce = null;
  }

  #startRetrying(): void {
    if (this.#retry !== null) return;

    this.#retry = setInterval(this.#retryNow, SAVE_RETRY_INTERVAL_MS);
    window.addEventListener("online", this.#retryNow);
  }

  #stopRetrying(): void {
    if (this.#retry === null) return;

    clearInterval(this.#retry);
    this.#retry = null;
    window.removeEventListener("online", this.#retryNow);
  }
}
