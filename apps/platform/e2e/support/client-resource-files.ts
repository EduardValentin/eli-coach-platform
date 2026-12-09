import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

export function storedResourceIdsOf(
  folder: string,
  clientId: string,
): string[] {
  const clientDirectory = resolve(folder, clientId);

  if (!existsSync(clientDirectory)) return [];

  return readdirSync(clientDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}
