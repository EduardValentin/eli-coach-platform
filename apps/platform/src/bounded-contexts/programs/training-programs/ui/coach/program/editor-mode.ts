import {
  programBuilderPath,
  programTextsPath,
} from "~/bounded-contexts/programs/training-programs/public/paths";

export type EditorMode = "structure" | "texts";

type ModeLocation = { pathname: string; search: string; hash: string };

const TRAILING_SLASHES = /\/+$/;

/** The mode the builder's address names, wherever the app is served from. */
export function modeOfPath(pathname: string): EditorMode {
  const path = pathname.replace(TRAILING_SLASHES, "");
  const textsSuffix = programTextsPath("").slice(programBuilderPath("").length);

  return path.endsWith(textsSuffix) ? "texts" : "structure";
}

export function modeLocation(
  mode: EditorMode,
  {
    clientId,
    search,
    hash,
  }: { clientId: string; search: string; hash: string },
): ModeLocation {
  const pathname =
    mode === "texts"
      ? programTextsPath(clientId)
      : programBuilderPath(clientId);

  return { pathname, search, hash };
}
