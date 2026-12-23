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
  #inFlight = false;
  #answersToIgnore = 0;
  #ended = false;
  #debounce: ReturnType<typeof setTimeout> | null = null;
  #retry: ReturnType<typeof setInterval> | null = null;
  readonly #retryNow = () => {
    if (!this.#inFlight) this.#send("now");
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
      if (!this.#inFlight) this.#send("now");
    }, SAVE_DEBOUNCE_MS);
  }

  stop(): void {
    this.#cancelDebounce();
    this.#stopRetrying();
    this.#unsent = false;
    if (this.#inFlight) this.#answersToIgnore += 1;
    this.#inFlight = false;
  }

  leave(): void {
    if (this.#ended) return;

    if (this.#unsent) this.#send("while-leaving");
    this.stop();
    this.#ended = true;
  }

  #send(sending: "now" | "while-leaving"): void {
    const request = this.#latest;
    if (request === null) return;

    this.#inFlight = true;
    const ignoredBefore = this.#answersToIgnore;
    void this.#options
      .keep(request, sending)
      .catch((): KeepOutcome => "failed")
      .then((outcome) => {
        if (this.#ended || this.#answersToIgnore !== ignoredBefore) return;

        this.#inFlight = false;
        this.#settle(request, outcome);
      });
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
    if (this.#debounce === null) this.#send("now");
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
