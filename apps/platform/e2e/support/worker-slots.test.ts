import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { e2eDirectory } from "./repo-paths";
import {
  storageFoldersOf,
  templateDatabaseName,
  workerSlotOf,
  workerSlots,
} from "./worker-slots";

const DEV_DATABASE = "eli_coach_platform";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("workerSlotOf", () => {
  it.each([
    {
      index: 0,
      appPort: 3100,
      appUrl: "http://localhost:3100",
      databaseName: "eli_coach_platform_e2e_0",
      storageRoot: resolve(e2eDirectory, ".runtime/storage/slot-0"),
      serverClockFile: resolve(e2eDirectory, ".runtime/server-clock/slot-0"),
      coachNotificationEmail: "coach-notifications-0@e2e.invalid",
    },
    {
      index: 3,
      appPort: 3103,
      appUrl: "http://localhost:3103",
      databaseName: "eli_coach_platform_e2e_3",
      storageRoot: resolve(e2eDirectory, ".runtime/storage/slot-3"),
      serverClockFile: resolve(e2eDirectory, ".runtime/server-clock/slot-3"),
      coachNotificationEmail: "coach-notifications-3@e2e.invalid",
    },
  ])(
    "names slot $index's port, address, database, storage and coach mailbox",
    (expected) => {
      // arrange
      vi.stubEnv("DATABASE_NAME", DEV_DATABASE);

      // act
      const slot = workerSlotOf(expected.index);

      // assert
      expect(slot).toEqual(expected);
    },
  );

  it("gives no slot and not the template the dev database's name", () => {
    // arrange
    vi.stubEnv("DATABASE_NAME", DEV_DATABASE);

    // act
    const names = [
      templateDatabaseName(),
      ...[0, 1, 2, 3].map((index) => workerSlotOf(index).databaseName),
    ];

    // assert
    expect(names).not.toContain(DEV_DATABASE);
  });

  it.each([
    "appPort",
    "appUrl",
    "databaseName",
    "storageRoot",
    "coachNotificationEmail",
  ] as const)("gives no two slots the same %s", (field) => {
    // arrange
    vi.stubEnv("DATABASE_NAME", DEV_DATABASE);
    const indexes = [0, 1, 2, 3];

    // act
    const values = indexes.map((index) => workerSlotOf(index)[field]);

    // assert
    expect(new Set(values).size).toBe(indexes.length);
  });

  it("names the template database after the dev database", () => {
    // arrange
    vi.stubEnv("DATABASE_NAME", DEV_DATABASE);

    // act
    const template = templateDatabaseName();

    // assert
    expect(template).toBe("eli_coach_platform_e2e_template");
  });

  it("names a slot without throwing while DATABASE_NAME is unset", () => {
    // arrange
    vi.stubEnv("DATABASE_NAME", undefined);

    // act
    const slot = () => workerSlotOf(0);

    // assert
    expect(slot).not.toThrow();
  });
});

describe("workerSlots", () => {
  it("lists one slot per worker, from slot 0 on port 3100", () => {
    // arrange
    vi.stubEnv("DATABASE_NAME", DEV_DATABASE);

    // act
    const slots = workerSlots();

    // assert
    expect(slots.map((slot) => slot.appPort)).toEqual([3100, 3101, 3102, 3103]);
  });
});

describe("storageFoldersOf", () => {
  it("builds every storage folder of a slot under its storage root", () => {
    // arrange
    const slot = workerSlotOf(2);

    // act
    const folders = storageFoldersOf(slot);

    // assert
    expect(folders).toEqual({
      storeAssets: resolve(slot.storageRoot, "store-assets"),
      clientMedia: resolve(slot.storageRoot, "client-media"),
      clientResources: resolve(slot.storageRoot, "client-resources"),
      exerciseVideos: resolve(slot.storageRoot, "exercise-videos"),
      recipePhotos: resolve(slot.storageRoot, "recipe-photos"),
    });
  });
});
