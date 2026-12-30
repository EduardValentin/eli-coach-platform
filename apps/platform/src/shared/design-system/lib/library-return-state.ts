export type LibraryReturnState = { library: string };

export function libraryReturnState(search: string): LibraryReturnState {
  return { library: search };
}

export function carriedLibraryPath(
  state: unknown,
  paths: { fallback: string; library: string },
): string {
  return isLibraryReturnState(state)
    ? `${paths.library}${state.library}`
    : paths.fallback;
}

function isLibraryReturnState(state: unknown): state is LibraryReturnState {
  return (
    typeof state === "object" &&
    state !== null &&
    "library" in state &&
    typeof state.library === "string" &&
    state.library.startsWith("?")
  );
}
