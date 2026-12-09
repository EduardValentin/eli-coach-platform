import { vi } from "vitest";

const PIXELS_PER_EM = 16;

export function matchesNarrowerThan(query: string, width: number): boolean {
  const match = /width < ([\d.]+)em/.exec(query);

  return match !== null && width < Number(match[1]) * PIXELS_PER_EM;
}

export function stubMatchMedia(matches: (query: string) => boolean): void {
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    matches: matches(query),
    media: query,
    removeEventListener: () => {},
  }));
}
