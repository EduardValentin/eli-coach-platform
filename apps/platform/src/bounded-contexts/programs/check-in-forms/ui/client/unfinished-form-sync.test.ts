// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CheckInFormDraft } from "~/bounded-contexts/programs/check-in-forms/public/check-in-form-answers";

import type { KeepOutcome } from "./unfinished-form-save-requests";
import {
  UnfinishedFormSync,
  type Refusal,
  type SaveState,
} from "./unfinished-form-sync";

type Sending = "now" | "while-leaving";

type KeepCall = {
  request: { sendId: string; answers: CheckInFormDraft };
  sending: Sending;
  answer: (outcome: KeepOutcome) => Promise<void>;
};

const SEND_ID = "5f1c3a8e-7b2d-4e6f-9a0b-1c2d3e4f5a6b";
const DEBOUNCE_MS = 400;
const RETRY_MS = 15_000;

const EMPTY: CheckInFormDraft = {
  overallFeeling: null,
  energy: null,
  sleep: null,
  sessionsDone: null,
  wentWell: "",
  wasHard: "",
  pain: null,
  painWhere: "",
  painWhen: "",
  nutritionEase: null,
  nutritionComment: "",
  anythingElse: "",
};

let syncs: UnfinishedFormSync[] = [];

function wentWell(text: string) {
  return { sendId: SEND_ID, answers: { ...EMPTY, wentWell: text } };
}

function startSync() {
  const calls: KeepCall[] = [];
  const states: SaveState[] = [];
  const refusals: Refusal[] = [];
  const keep = vi.fn(
    (request: KeepCall["request"], sending: Sending) =>
      new Promise<KeepOutcome>((resolve) => {
        calls.push({
          request,
          sending,
          answer: async (outcome) => {
            resolve(outcome);
            await vi.advanceTimersByTimeAsync(0);
          },
        });
      }),
  );
  const sync = new UnfinishedFormSync({
    keep,
    onState: (state) => states.push(state),
    onRefused: (refusal) => refusals.push(refusal),
  });
  syncs.push(sync);

  return { calls, refusals, states, sync };
}

function wentWellOf(call: KeepCall | undefined): string | undefined {
  return call?.request.answers.wentWell;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const sync of syncs) sync.stop();
  syncs = [];
  vi.useRealTimers();
});

describe("UnfinishedFormSync", () => {
  it("makes one save with the last answers for three changes within 400 ms", async () => {
    // arrange
    const { calls, states, sync } = startSync();

    // act
    sync.changed(wentWell("K"));
    await vi.advanceTimersByTimeAsync(150);
    sync.changed(wentWell("Ke"));
    await vi.advanceTimersByTimeAsync(150);
    sync.changed(wentWell("Kept"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1);
    const beforeTheWait = calls.length;
    await vi.advanceTimersByTimeAsync(1);
    await calls[0]?.answer("kept");

    // assert
    expect(beforeTheWait).toBe(0);
    expect(calls.map(wentWellOf)).toEqual(["Kept"]);
    expect(calls[0]?.request.sendId).toBe(SEND_ID);
    expect(calls[0]?.sending).toBe("now");
    expect(states.at(-1)).toBe("saved");
  });

  it("sends a change made during a save once after it answers, with the newest answers, and the earlier answer does not change the state", async () => {
    // arrange
    const { calls, states, sync } = startSync();
    sync.changed(wentWell("first"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    // act
    sync.changed(wentWell("second"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    sync.changed(wentWell("third"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const whileTheFirstIsInFlight = calls.length;
    await calls[0]?.answer("kept");
    const stateAfterTheEarlierAnswer = states.at(-1);
    await calls[1]?.answer("kept");
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(whileTheFirstIsInFlight).toBe(1);
    expect(stateAfterTheEarlierAnswer).toBe("saving");
    expect(calls.map(wentWellOf)).toEqual(["first", "third"]);
    expect(states.at(-1)).toBe("saved");
  });

  it("shows saving from the change until the save answers", async () => {
    // arrange
    const { calls, states, sync } = startSync();

    // act
    sync.changed(wentWell("Kept"));
    const onChange = [...states];
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const whileSaving = [...states];
    await calls[0]?.answer("kept");

    // assert
    expect(onChange).toEqual(["saving"]);
    expect(whileSaving).toEqual(["saving"]);
    expect(states).toEqual(["saving", "saved"]);
  });

  it("is unsaved after a failure, retries after 15 seconds with the latest entries and stays unsaved until a save is kept", async () => {
    // arrange
    const { calls, states, sync } = startSync();
    sync.changed(wentWell("first"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);

    // act
    await calls[0]?.answer("failed");
    const afterTheFailure = states.at(-1);
    sync.changed(wentWell("second"));
    const afterAChangeWhileUnsaved = states.at(-1);
    await vi.advanceTimersByTimeAsync(RETRY_MS - 1);
    const beforeTheRetry = calls.length;
    await vi.advanceTimersByTimeAsync(1);
    await calls[1]?.answer("failed");
    const afterAFailedRetry = states.at(-1);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    await calls[2]?.answer("kept");
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(afterTheFailure).toBe("unsaved");
    expect(afterAChangeWhileUnsaved).toBe("unsaved");
    expect(beforeTheRetry).toBe(1);
    expect(afterAFailedRetry).toBe("unsaved");
    expect(calls.map(wentWellOf)).toEqual(["first", "second", "second"]);
    expect(states).toEqual(["saving", "unsaved", "saved"]);
  });

  it("retries at once when the browser is back online after a failure", async () => {
    // arrange
    const { calls, states, sync } = startSync();
    sync.changed(wentWell("Kept"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    await calls[0]?.answer("failed");

    // act
    window.dispatchEvent(new Event("online"));
    await calls[1]?.answer("kept");

    // assert
    expect(calls.map(wentWellOf)).toEqual(["Kept", "Kept"]);
    expect(states.at(-1)).toBe("saved");
  });

  it.each(["already-sent", "unavailable"] as const)(
    "tells of %s once and makes no further save",
    async (refusal) => {
      // arrange
      const { calls, refusals, sync } = startSync();
      sync.changed(wentWell("first"));
      await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
      sync.changed(wentWell("second"));

      // act
      await calls[0]?.answer(refusal);
      sync.changed(wentWell("third"));
      await vi.advanceTimersByTimeAsync(RETRY_MS);
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(RETRY_MS);

      // assert
      expect(refusals).toEqual([refusal]);
      expect(calls).toHaveLength(1);
    },
  );

  it("drops a waiting save when stopped and ignores the answer of one in flight", async () => {
    // arrange
    const { calls, refusals, states, sync } = startSync();
    sync.changed(wentWell("first"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    sync.changed(wentWell("second"));

    // act
    sync.stop();
    const statesWhenStopped = [...states];
    await calls[0]?.answer("already-sent");
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(calls).toHaveLength(1);
    expect(refusals).toEqual([]);
    expect(states).toEqual(statesWhenStopped);
  });

  it("saves again after a stop when the answers change", async () => {
    // arrange
    const { calls, states, sync } = startSync();
    sync.changed(wentWell("first"));
    sync.stop();

    // act
    sync.changed(wentWell("second"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    await calls[0]?.answer("kept");

    // assert
    expect(calls.map(wentWellOf)).toEqual(["second"]);
    expect(states.at(-1)).toBe("saved");
  });

  it("sends a waiting save at once while leaving, then makes no further save", async () => {
    // arrange
    const { calls, sync } = startSync();
    sync.changed(wentWell("Kept"));

    // act
    sync.leave();
    const atOnce = calls.map(({ sending }) => sending);
    sync.changed(wentWell("after leaving"));
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(atOnce).toEqual(["while-leaving"]);
    expect(calls.map(wentWellOf)).toEqual(["Kept"]);
  });

  it("sends her last change while leaving only once the save on the network answers", async () => {
    // arrange
    const { calls, sync } = startSync();
    sync.changed(wentWell("older"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    sync.changed(wentWell("newer"));

    // act
    sync.leave();
    const whileTheOlderIsOnTheNetwork = calls.length;
    await calls[0]?.answer("kept");
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(whileTheOlderIsOnTheNetwork).toBe(1);
    expect(calls.map(wentWellOf)).toEqual(["older", "newer"]);
    expect(calls[1]?.sending).toBe("while-leaving");
  });

  it("waits for a save it stopped listening to before saving a later change", async () => {
    // arrange
    const { calls, states, sync } = startSync();
    sync.changed(wentWell("before the send"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    sync.stop();

    // act
    sync.changed(wentWell("after the send"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    const whileTheStoppedOneIsOnTheNetwork = calls.length;
    await calls[0]?.answer("kept");
    await calls[1]?.answer("kept");
    await vi.advanceTimersByTimeAsync(RETRY_MS);

    // assert
    expect(whileTheStoppedOneIsOnTheNetwork).toBe(1);
    expect(calls.map(wentWellOf)).toEqual([
      "before the send",
      "after the send",
    ]);
    expect(calls[1]?.sending).toBe("now");
    expect(states.at(-1)).toBe("saved");
  });

  it("sends nothing while leaving when every change is kept", async () => {
    // arrange
    const { calls, sync } = startSync();
    sync.changed(wentWell("Kept"));
    await vi.advanceTimersByTimeAsync(DEBOUNCE_MS);
    await calls[0]?.answer("kept");

    // act
    sync.leave();

    // assert
    expect(calls).toHaveLength(1);
  });
});
