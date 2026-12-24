export type SuiteDatabaseKind = "run" | "building" | "template";

const NAME_AFTER_PREFIX: Record<SuiteDatabaseKind, RegExp> = {
  run: /^run_[a-z0-9]+_[0-9]+$/,
  building: /^building_[a-z0-9]+$/,
  template: /^template_[0-9a-f]{12}$/,
};

const POSTGRES_NAME_LIMIT = 63;

// knip imports playwright.config.ts without the repo root .env, so a missing
// DATABASE_NAME must not throw here; prepare-run.ts refuses to start without it.
function suiteDatabasePrefix(): string {
  return `${process.env.DATABASE_NAME ?? ""}_e2e_`;
}

export function runDatabaseName(runId: string, index: number): string {
  return `${suiteDatabasePrefix()}run_${runId}_${index}`;
}

export function buildingDatabaseName(runId: string): string {
  return `${suiteDatabasePrefix()}building_${runId}`;
}

export function templateDatabaseNameFor(fingerprint: string): string {
  return `${suiteDatabasePrefix()}template_${fingerprint}`;
}

export function suiteDatabaseKindOf(
  name: string,
): SuiteDatabaseKind | undefined {
  const prefix = suiteDatabasePrefix();

  if (!name.startsWith(prefix)) {
    return undefined;
  }

  const rest = name.slice(prefix.length);
  const kinds = Object.keys(NAME_AFTER_PREFIX) as SuiteDatabaseKind[];

  return kinds.find((kind) => NAME_AFTER_PREFIX[kind].test(rest));
}

export function longestNameProblem(
  names: readonly string[],
): string | undefined {
  const tooLong = names.find((name) => name.length > POSTGRES_NAME_LIMIT);

  return tooLong === undefined
    ? undefined
    : `The database name ${tooLong} is longer than the ${POSTGRES_NAME_LIMIT} characters Postgres allows. Use a shorter DATABASE_NAME.`;
}
