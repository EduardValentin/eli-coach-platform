import { describe, expect, it } from "vitest";

import { appAddressOf } from "./app-address";

describe("appAddressOf", () => {
  it("carries the base path and ends without a slash", () => {
    // arrange
    const options = {
      publicAppUrl: "https://evoa.example",
      appBasePath: "/eli-coach-platform",
    };

    // act
    const address = appAddressOf(options);

    // assert
    expect(address).toBe("https://evoa.example/eli-coach-platform");
  });

  it.each(["/", ""])(
    "is the public address alone under the base path %j",
    (appBasePath) => {
      // arrange
      const options = { publicAppUrl: "https://evoa.example/", appBasePath };

      // act
      const address = appAddressOf(options);

      // assert
      expect(address).toBe("https://evoa.example");
    },
  );
});
