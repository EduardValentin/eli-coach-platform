import type { ReactNode } from "react";

import { formatFileSize } from "../lib/format-file-size";

export function FileSize({ sizeBytes }: { sizeBytes: number }) {
  return (
    <p className="text-sm text-text-secondary tabular-nums">
      {formatFileSize(sizeBytes)}
    </p>
  );
}

export function FileRow({
  preview,
  name,
  status,
  action,
}: {
  preview: ReactNode;
  name: ReactNode;
  status: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-field border border-control-border-soft bg-surface-base p-3">
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-field bg-surface-quiet text-text-secondary"
      >
        {preview}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="truncate text-sm font-medium text-text-primary">{name}</p>
        {status}
      </div>
      {action}
    </div>
  );
}
