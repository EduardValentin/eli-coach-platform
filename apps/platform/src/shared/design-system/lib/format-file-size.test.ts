import { describe, expect, it } from "vitest";

import { formatFileSize } from "./format-file-size";

describe("formatFileSize", () => {
  it.each([
    { bytes: 512, size: "512 B" },
    { bytes: 1024, size: "1 KB" },
    { bytes: 96_000, size: "94 KB" },
    { bytes: 1_840_000, size: "1.8 MB" },
    { bytes: 25 * 1024 * 1024, size: "25.0 MB" },
  ])("reads $bytes bytes as $size", ({ bytes, size }) => {
    // arrange, act
    const formatted = formatFileSize(bytes);

    // assert
    expect(formatted).toBe(size);
  });
});
