import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { platformDirectory } from "./repo-paths";
import { isRouteTypesFileError } from "./route-types";

const ROUTE_TYPES = resolve(platformDirectory, ".react-router/types");

function missingFile(path: string): Error {
  return Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT", path });
}

describe("isRouteTypesFileError", () => {
  it.each([ROUTE_TYPES, resolve(ROUTE_TYPES, "src/+types/root.ts")])(
    "recognises a failure on %s",
    (path) => {
      // act
      const recognised = isRouteTypesFileError(missingFile(path));

      // assert
      expect(recognised).toBe(true);
    },
  );

  it.each([
    [
      "a file elsewhere",
      missingFile(resolve(platformDirectory, "src/root.tsx")),
    ],
    ["a folder with a longer name", missingFile(`${ROUTE_TYPES}-old`)],
    ["an error without a path", new Error("boom")],
    ["a rejection without a reason", undefined],
  ])("does not recognise %s", (_case, error) => {
    // act
    const recognised = isRouteTypesFileError(error);

    // assert
    expect(recognised).toBe(false);
  });
});
