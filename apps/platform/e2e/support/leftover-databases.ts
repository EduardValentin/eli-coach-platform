import { suiteDatabaseKindOf } from "./suite-database-names";

export type ListedDatabase = { name: string; stampedAt: Date | undefined };

export type LeftoverQuestion = {
  listed: readonly ListedDatabase[];
  now: Date;
  neededTemplate: string;
};

const ABANDONED_RUN_AGE_MS = 2 * 60 * 60 * 1000;
const STALE_TEMPLATE_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function selectLeftoverDatabases({
  listed,
  now,
  neededTemplate,
}: LeftoverQuestion): string[] {
  const isLeftover = ({ name, stampedAt }: ListedDatabase): boolean => {
    const kind = suiteDatabaseKindOf(name);

    if (kind === undefined || name === neededTemplate) {
      return false;
    }

    if (stampedAt === undefined) {
      return kind !== "template";
    }

    const age = now.getTime() - stampedAt.getTime();

    return (
      age > (kind === "template" ? STALE_TEMPLATE_AGE_MS : ABANDONED_RUN_AGE_MS)
    );
  };

  return listed.filter(isLeftover).map(({ name }) => name);
}
