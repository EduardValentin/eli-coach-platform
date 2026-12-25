import { resolve, sep } from "node:path";

import { platformDirectory } from "./repo-paths.ts";

const routeTypesDirectory = resolve(platformDirectory, ".react-router/types");

export function isRouteTypesFileError(error: unknown): boolean {
  const path = (error as NodeJS.ErrnoException | undefined)?.path;

  return (
    typeof path === "string" &&
    `${path}${sep}`.startsWith(`${routeTypesDirectory}${sep}`)
  );
}

// React Router's dev server rewrites the route types in a folder that every
// server of the checkout shares, so two that start together can remove each
// other's files. Only the type checker reads them, and it writes its own.
export function surviveRouteTypesFileErrors(): void {
  process.on("unhandledRejection", (error) => {
    if (!isRouteTypesFileError(error)) {
      throw error;
    }
  });
}
