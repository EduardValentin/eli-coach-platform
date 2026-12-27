import {
  formatDayMonth,
  useCalendarDayTimeZone,
  WIDGET_TITLE_CLASS,
} from "~/shared/design-system/lib";
import { CollapsiblePortalWidget } from "~/shared/design-system/portal";
import { Badge } from "~/shared/design-system/primitives";
import { History } from "lucide-react";
import type { ReactNode } from "react";

import type { ProgramVersionRow } from "~/bounded-contexts/programs/training-programs/public/program-page";

import { VersionChangeNote } from "./version-change-note";

type VersionStatus = ProgramVersionRow["status"];

/** A row of the list; the client's list knows no status, since it shows none. */
export type ListedVersion = Omit<ProgramVersionRow, "status"> & {
  status?: VersionStatus;
};

type VersionStates = "shown" | "hidden";

const STATUS_LABELS: Record<VersionStatus, string> = {
  published: "Published",
  draft: "Draft",
  superseded: "Superseded",
};

const STATUS_TONES = {
  published: "success",
  draft: "pending",
  superseded: "muted",
} as const satisfies Record<VersionStatus, string>;

/** `publishedNumber` is the published version's number, the version a draft starts from. */
type ProgramVersionsProps = {
  versions: readonly ListedVersion[];
  publishedNumber: number;
  states: VersionStates;
  action: (version: ListedVersion) => ReactNode;
};

export function ProgramVersions({
  versions,
  publishedNumber,
  states,
  action,
}: ProgramVersionsProps) {
  const timeZone = useCalendarDayTimeZone();

  if (versions.length === 0) return null;

  return (
    <CollapsiblePortalWidget
      headingId="program-versions"
      icon={History}
      title="Versions"
    >
      <ol className="divide-y divide-border-subtle">
        {[...versions].reverse().map((version) => (
          <li
            className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0"
            key={version.number}
          >
            <div className="grid min-w-0 gap-1">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span
                  className={WIDGET_TITLE_CLASS}
                >{`Version ${version.number}`}</span>
                {states === "shown" && version.status && (
                  <Badge tone={STATUS_TONES[version.status]}>
                    {STATUS_LABELS[version.status]}
                  </Badge>
                )}
                {version.publishedAt && (
                  <span className="text-text-secondary tabular-nums">
                    {formatDayMonth(version.publishedAt, timeZone)}
                  </span>
                )}
                {version.status === "draft" && (
                  <span className="text-text-secondary">{`from version ${publishedNumber}`}</span>
                )}
              </p>
              <VersionChangeNote changeNote={version.changeNote} />
            </div>
            {action(version)}
          </li>
        ))}
      </ol>
    </CollapsiblePortalWidget>
  );
}
