import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { e2eDirectory } from "./repo-paths";
import {
  reportDirectoryOf,
  resultsDirectoryOf,
  runDirectoryOf,
  storageFoldersOf,
  templateDatabaseName,
  workerSlotOf,
  workerSlots,
} from "./worker-slots";

beforeEach(() => {
  vi.stubEnv("DATABASE_NAME", "eli_coach_platform");
  vi.stubEnv("E2E_RUN_ID", "mabc12xy");
  vi.stubEnv("E2E_APP_PORTS", "51001,51002");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("workerSlotOf", () => {
  it("names a slot's port, address, database, storage, clock file and coach mailbox after the run", () => {
    // act
    const slot = workerSlotOf(1);

    // assert
    expect(slot).toEqual({
      index: 1,
      appPort: 51002,
      appUrl: "http://localhost:51002",
      databaseName: "eli_coach_platform_e2e_run_mabc12xy_1",
      storageRoot: resolve(
        e2eDirectory,
        ".runtime/runs/mabc12xy/storage/slot-1",
      ),
      serverClockFile: resolve(
        e2eDirectory,
        ".runtime/runs/mabc12xy/server-clock/slot-1",
      ),
      coachNotificationEmail: "coach-notifications-1@e2e.invalid",
    });
  });

  it.each([2, -1])("refuses slot %i, which the run does not have", (index) => {
    // act
    const slot = () => workerSlotOf(index);

    // assert
    expect(slot).toThrow(`Worker slot ${index} is not part of this run.`);
  });
});

describe("workerSlots", () => {
  it("lists one slot per app port, in order", () => {
    // act
    const slots = workerSlots();

    // assert
    expect(slots).toHaveLength(2);
    expect(slots.map(({ index, appPort }) => [index, appPort])).toEqual([
      [0, 51001],
      [1, 51002],
    ]);
  });

  it.each([
    "appPort",
    "appUrl",
    "databaseName",
    "storageRoot",
    "serverClockFile",
    "coachNotificationEmail",
  ] as const)("gives no two slots the same %s", (field) => {
    // act
    const values = workerSlots().map((slot) => slot[field]);

    // assert
    expect(new Set(values).size).toBe(2);
  });

  it.each([undefined, ""])(
    "lists no slot while E2E_APP_PORTS is %j",
    (appPorts) => {
      // arrange
      vi.stubEnv("E2E_APP_PORTS", appPorts);

      // act
      const slots = workerSlots();

      // assert
      expect(slots).toEqual([]);
    },
  );

  it("can be imported and asked for slots without any run environment", async () => {
    // arrange
    vi.stubEnv("DATABASE_NAME", undefined);
    vi.stubEnv("E2E_RUN_ID", undefined);
    vi.stubEnv("E2E_APP_PORTS", undefined);
    vi.resetModules();

    // act
    const imported = await import("./worker-slots");

    // assert
    expect(imported.workerSlots()).toEqual([]);
  });
});

describe("templateDatabaseName", () => {
  it("is the template the run was given", () => {
    // arrange
    vi.stubEnv(
      "E2E_TEMPLATE_DATABASE",
      "eli_coach_platform_e2e_template_0123456789ab",
    );

    // act
    const template = templateDatabaseName();

    // assert
    expect(template).toBe("eli_coach_platform_e2e_template_0123456789ab");
  });
});

describe("the folders of a run", () => {
  it("are named after the run", () => {
    // act
    const folders = [runDirectoryOf, resultsDirectoryOf, reportDirectoryOf].map(
      (directoryOf) => directoryOf("mabc12xy"),
    );

    // assert
    expect(folders).toEqual([
      resolve(e2eDirectory, ".runtime/runs/mabc12xy"),
      resolve(e2eDirectory, "test-results/mabc12xy"),
      resolve(e2eDirectory, "playwright-report/mabc12xy"),
    ]);
  });
});

describe("storageFoldersOf", () => {
  it("builds every storage folder of a slot under its storage root", () => {
    // arrange
    const slot = workerSlotOf(1);

    // act
    const folders = storageFoldersOf(slot);

    // assert
    const storageRoot = resolve(
      e2eDirectory,
      ".runtime/runs/mabc12xy/storage/slot-1",
    );
    expect(folders).toEqual({
      storeAssets: resolve(storageRoot, "store-assets"),
      clientMedia: resolve(storageRoot, "client-media"),
      clientResources: resolve(storageRoot, "client-resources"),
      exerciseVideos: resolve(storageRoot, "exercise-videos"),
      recipePhotos: resolve(storageRoot, "recipe-photos"),
    });
  });
});
