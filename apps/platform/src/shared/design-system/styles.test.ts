import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const currentDirectory = dirname(fileURLToPath(import.meta.url));

async function cssFor(candidate: string): Promise<string> {
  const styles = readFileSync(resolve(currentDirectory, "styles.css"), "utf8");
  const compiler = await compile(`@tailwind utilities;\n${styles}`);

  return compiler.build([candidate]);
}

describe("the printed program's layout variants", () => {
  it("applies the sheet layout in print at any page width and on a screen from 40rem", async () => {
    // arrange
    const candidate = "sheet:hidden";

    // act
    const css = await cssFor(candidate);

    // assert
    expect(css).toMatch(
      /@media print, \(width >= 40rem\)\s*\{[^}]*display: none/,
    );
  });

  it("applies the phone layout only on a screen narrower than 40rem", async () => {
    // arrange
    const candidate = "phone:hidden";

    // act
    const css = await cssFor(candidate);

    // assert
    expect(css).toMatch(
      /@media screen and \(width < 40rem\)\s*\{[^}]*display: none/,
    );
  });
});

describe("the hit-area-above utility", () => {
  it("grows the pointer target above the control only, never below it", async () => {
    // arrange
    const candidate = "hit-area-above";

    // act
    const css = await cssFor(candidate);

    // assert
    expect(css).toMatch(
      /\.hit-area-above::before\s*\{[^}]*inset-block-start: min\(0px, calc\(100% - var\(--size-hit-target\)\)\)/,
    );
    expect(css).toMatch(/\.hit-area-above::before\s*\{[^}]*inset-block-end: 0/);
  });
});

describe("the hit-area-end utility", () => {
  it("ends the pointer target 2px past the control's end", async () => {
    // arrange
    const candidate = "hit-area-end";

    // act
    const css = await cssFor(candidate);

    // assert
    expect(css).toMatch(
      /\.hit-area-end::before\s*\{[^}]*inset-inline-start: calc\(100% - var\(--size-hit-target\) \+ 2px\)/,
    );
    expect(css).toMatch(
      /\.hit-area-end::before\s*\{[^}]*inset-inline-end: -2px/,
    );
  });
});
