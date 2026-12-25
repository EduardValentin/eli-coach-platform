import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { removeOldFolders } from "./leftover-folders";

const NOW = new Date("2026-03-20T12:00:00.000Z");
const DAY_MS = 24 * 60 * 60 * 1000;

let root: string;

function lastChangedDaysAgo(path: string, days: number): void {
  const changedAt = new Date(NOW.getTime() - days * DAY_MS);
  utimesSync(path, changedAt, changedAt);
}

function folderChangedDaysAgo(path: string, days: number): string {
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "trace.zip"), "");
  lastChangedDaysAgo(path, days);

  return path;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "leftover-folders-"));
});

afterEach(() => {
  rmSync(root, { force: true, recursive: true });
});

describe("removeOldFolders", () => {
  it("removes the folders last changed more than seven days ago and keeps everything else", () => {
    // arrange
    const runs = join(root, "runs");
    const reports = join(root, "playwright-report");
    const oldRun = folderChangedDaysAgo(join(runs, "old-run"), 8);
    const recentRun = folderChangedDaysAgo(join(runs, "recent-run"), 6);
    const oldReport = folderChangedDaysAgo(join(reports, "old-run"), 8);
    const recentReport = folderChangedDaysAgo(join(reports, "recent-run"), 6);
    const oldFile = join(runs, "notes.txt");
    writeFileSync(oldFile, "");
    lastChangedDaysAgo(oldFile, 8);

    // act
    const removed = removeOldFolders(
      [runs, reports, join(root, "test-results")],
      NOW,
    );

    // assert
    expect(removed).toEqual([oldRun, oldReport]);
    expect([oldRun, oldReport].map((folder) => existsSync(folder))).toEqual([
      false,
      false,
    ]);
    expect(
      [recentRun, recentReport, oldFile].map((path) => existsSync(path)),
    ).toEqual([true, true, true]);
  });
});
