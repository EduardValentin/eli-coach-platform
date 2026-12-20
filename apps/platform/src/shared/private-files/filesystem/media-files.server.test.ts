import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writeNewFile } from "./media-files.server";

type HandleStep = "writeFile" | "sync" | "close";

const failing = vi.hoisted(() => ({ step: null as HandleStep | null }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();

  return {
    ...actual,
    open: async (...args: Parameters<typeof actual.open>) => {
      const file = await actual.open(...args);
      const step = failing.step;
      if (step === null) return file;

      return new Proxy(file, {
        get(target, property, receiver) {
          const original = Reflect.get(target, property, receiver) as unknown;
          if (typeof original !== "function") return original;
          if (property !== step) return original.bind(target);

          return async () => {
            if (step === "writeFile") {
              await target.write(Buffer.from("partial"));
            }
            if (step === "close") {
              await target.close();
            }
            throw Object.assign(new Error("No space left on device"), {
              code: "ENOSPC",
            });
          };
        },
      });
    },
  };
});

describe("writeNewFile", () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "media-files-"));
    failing.step = null;
  });

  afterEach(async () => {
    failing.step = null;
    await rm(folder, { force: true, recursive: true });
  });

  it.each<HandleStep>(["writeFile", "sync", "close"])(
    "leaves no file behind when %s fails after the file was created",
    async (step) => {
      // arrange
      failing.step = step;
      const path = join(folder, "new.bin");

      // act
      const writing = writeNewFile(path, new Uint8Array([1, 2, 3]));

      // assert
      await expect(writing).rejects.toThrow("No space left on device");
      expect(await readdir(folder)).toEqual([]);
    },
  );

  it("keeps a file that was already there and answers already-exists", async () => {
    // arrange
    const path = join(folder, "existing.bin");
    await writeFile(path, "kept");

    // act
    const writing = await writeNewFile(path, new Uint8Array([1, 2, 3]));

    // assert
    expect(writing).toBe("already-exists");
    expect(await readFile(path, "utf8")).toBe("kept");
  });

  it("writes the bytes to a new file", async () => {
    // arrange
    const path = join(folder, "new.bin");

    // act
    const writing = await writeNewFile(path, new Uint8Array([1, 2, 3]));

    // assert
    expect(writing).toBe("written");
    expect([...(await readFile(path))]).toEqual([1, 2, 3]);
  });
});
