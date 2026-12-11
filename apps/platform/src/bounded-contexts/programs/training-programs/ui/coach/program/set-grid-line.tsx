import { Plus, X } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn, LABEL_CLASS } from "~/shared/design-system/lib";
import {
  Button,
  Checkbox,
  LabelSuffix,
} from "~/shared/design-system/primitives";

import {
  ProgramProgression,
  WeekEditing,
  type ResolvedSet,
  type ResolvedWeek,
  type SetTarget,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  formatRange,
  numberedSets,
  type Range,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import { SetMark } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/set-mark";
import { WARM_UP_RIR_MARK } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/set-table";

import { useEditorAnnouncer } from "./editor-announcer";
import { IconActionButton } from "./icon-action-button";
import {
  parseRange,
  parseWeight,
  parseWholeNumber,
  RANGE_PROBLEM,
  RIR_PROBLEM,
  WEIGHT_PROBLEM,
} from "./row-fields";
import { useRowTextField } from "./row-text-field";
import {
  descriptionOf,
  FIRST_WEEK,
  formatWeight,
  headerLabels,
  NO_WEIGHT,
  parseOptional,
  planWeekOf,
  typedReps,
  typedRir,
  typedValue,
  typedWeight,
  weekSetName,
  type Frame,
  type HeaderLabel,
  type HeaderShown,
  type SetActions,
  type SetInWeek,
  type TypedValue,
  type WeekActions,
} from "./set-grid-frame";

const MOVE_HINT =
  "Arrow Up and Arrow Down move to the same field of the set above or below.";

type SetCellProps = { className?: string; children?: ReactNode };

function SetCell({ className, children }: SetCellProps) {
  return (
    <td className={cn("grid min-w-0 content-start", className)} role="cell">
      {children}
    </td>
  );
}

function StaticCell({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex h-(--size-control-md) items-center px-3 text-sm tabular-nums @max-set-line:justify-center @max-set-line:px-1.5",
        className,
      )}
    >
      {children}
    </span>
  );
}

type SetLineProps = {
  columns: string;
  setId: string;
  kind: ResolvedSet["kind"];
  lead: ReactNode;
  cells: ReactNode;
  switcher: ReactNode;
  problems: ReactNode;
  actions?: ReactNode;
};

/** A field's problem shows under the line, across the fields, only while there is one; it is also in the field's description. */
function SetLine({
  columns,
  lead,
  cells,
  switcher,
  problems,
  actions,
  setId,
  kind,
}: SetLineProps) {
  return (
    <tr
      className={cn("grid items-center gap-x-2 gap-y-2", columns)}
      data-kind={kind}
      data-set-id={setId}
      role="row"
    >
      <th
        className="row-start-1 flex min-w-0 items-center text-left font-normal [grid-column:1/-3] @set-line:row-start-auto @set-line:[grid-column:auto]"
        role="rowheader"
        scope="row"
      >
        {lead}
      </th>
      <td
        className="row-start-1 flex justify-end [grid-column:-3/-1] @set-line:row-start-auto @set-line:justify-start @set-line:[grid-column:auto]"
        role="cell"
      >
        {switcher}
      </td>
      {cells}
      <td
        className="row-start-2 flex items-center justify-end [grid-column:-2/-1] @set-line:row-start-auto"
        role="cell"
      >
        {actions}
      </td>
      {problems && (
        <td
          className="col-span-full flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 @set-line:row-start-2 @set-line:[grid-column:3/-2]"
          role="cell"
        >
          {problems}
        </td>
      )}
    </tr>
  );
}

const HEADER_SHOWN_CLASS: Record<HeaderShown, string> = {
  always: "",
  wide: "sr-only @set-line:not-sr-only",
  never: "sr-only",
};

function HeaderText({ label }: { label: HeaderLabel }) {
  if (label.key === "weight") {
    return (
      <>
        <span aria-hidden="true" className="@set-line:hidden">
          {label.suffix}
        </span>
        <span className="sr-only @set-line:not-sr-only">
          {label.text} <LabelSuffix>{label.suffix}</LabelSuffix>
        </span>
      </>
    );
  }
  if (!label.suffix) return label.text;

  return (
    <>
      {label.text}{" "}
      <LabelSuffix aria-hidden="true" className="whitespace-nowrap">
        {label.suffix}
      </LabelSuffix>
    </>
  );
}

function SetLineHeader({
  columns,
  labels,
}: {
  columns: string;
  labels: readonly HeaderLabel[];
}) {
  return (
    <thead role="rowgroup">
      <tr className={cn("grid gap-x-2 pb-1", columns, LABEL_CLASS)} role="row">
        {labels.map((label) => (
          <th
            className={cn(
              "text-left font-medium",
              HEADER_SHOWN_CLASS[label.shown],
            )}
            key={label.key}
            role="columnheader"
            scope="col"
          >
            <HeaderText label={label} />
          </th>
        ))}
      </tr>
    </thead>
  );
}

function useSetFields(frame: Frame, inWeek: SetInWeek) {
  const announce = useEditorAnnouncer();
  const { week, set } = inWeek;
  const name = weekSetName(frame, inWeek);
  const flows = week.week === FIRST_WEEK && frame.weeks.length > 1;

  function commit(
    target: SetTarget,
    field: string,
    typed: TypedValue | undefined,
  ) {
    const at = { week: week.week, setId: set.setId };
    const label = `${name} ${field}`;
    if (typed) {
      frame.onChange(WeekEditing.withTypedTargets(frame.row, at, typed.value));
      announce(
        `${label} ${typed.spoken}.${flows ? " Later weeks updated." : ""}`,
      );
      return;
    }
    if (set[target].source !== "typed") return;
    frame.onChange(WeekEditing.withoutTypedTarget(frame.row, at, target));
    announce(`${label} back to suggested.`);
  }

  const shared = {
    commitOn: "blur" as const,
    density: "compact" as const,
    selection: "all-on-focus" as const,
    className: "w-full",
  };
  const markOf = (target: SetTarget) =>
    set[target].source === "typed" ? ("changed" as const) : ("none" as const);
  const repsName = frame.repsName.toLowerCase();
  const reps = useRowTextField<Range | undefined>({
    ...shared,
    label: `${name} ${repsName}`,
    value: set.reps.value,
    format: (value) => (value ? formatRange(value) : ""),
    parse: parseOptional(parseRange),
    problem: RANGE_PROBLEM,
    mark: markOf("reps"),
    description: descriptionOf(frame, inWeek, "reps"),
    onCommit: (value) => commit("reps", repsName, typedValue(value, typedReps)),
  });
  const rir = useRowTextField<number | undefined>({
    ...shared,
    inputMode: "numeric",
    label: `${name} RIR`,
    value: set.rir.value,
    format: (value) => (value === undefined ? "" : String(value)),
    parse: parseOptional(parseWholeNumber),
    problem: RIR_PROBLEM,
    mark: markOf("rir"),
    description: descriptionOf(frame, inWeek, "rir"),
    onCommit: (value) => commit("rir", "RIR", typedValue(value, typedRir)),
  });
  const weight = useRowTextField<number | undefined>({
    ...shared,
    inputMode: "decimal",
    label: `${name} weight in kg`,
    placeholder: NO_WEIGHT,
    value: set.weightKg.value,
    format: formatWeight,
    parse: parseWeight,
    problem: WEIGHT_PROBLEM,
    mark: markOf("weightKg"),
    description: descriptionOf(frame, inWeek, "weightKg"),
    onCommit: (value) =>
      commit("weightKg", "weight", typedValue(value, typedWeight)),
  });

  return { name, reps, rir, weight };
}

type SetLineRowProps = { frame: Frame; inWeek: SetInWeek; actions: SetActions };

function SetLineRow({ frame, inWeek, actions }: SetLineRowProps) {
  const { week, set, number } = inWeek;
  const { name, reps, rir, weight } = useSetFields(frame, inWeek);
  const calibration = ProgramProgression.isCalibrationWeek(
    frame.context.block,
    week.week,
  );
  const warmUp = set.kind === "warm-up";
  const onlyWorking = WeekEditing.isOnlyWorkingSet(frame.row, {
    week: week.week,
    setId: set.setId,
  });
  const problems = [
    reps.problem,
    warmUp ? null : rir.problem,
    frame.showsWeight && !calibration ? weight.problem : null,
  ].filter(Boolean);

  return (
    <SetLine
      actions={
        onlyWorking ? null : (
          <IconActionButton
            className="ml-2 @set-line:ml-0"
            hint="Remove set"
            icon={X}
            label={`Remove ${name.toLowerCase()}`}
            onClick={() => actions.onRemove(inWeek)}
          />
        )
      }
      cells={
        <>
          <SetCell>{reps.field}</SetCell>
          <SetCell>
            {warmUp ? (
              <StaticCell className="text-text-secondary">
                <span aria-hidden="true">{WARM_UP_RIR_MARK}</span>
                <span className="sr-only">{`${name} RIR: none on a warm-up set`}</span>
              </StaticCell>
            ) : (
              rir.field
            )}
          </SetCell>
          {frame.showsWeight && (
            <SetCell>
              {calibration ? (
                <StaticCell className="text-text-secondary">
                  <span aria-hidden="true">{NO_WEIGHT}</span>
                  <span className="sr-only">{`${name} weight: none, the client finds it by RIR in the calibration week`}</span>
                </StaticCell>
              ) : (
                weight.field
              )}
            </SetCell>
          )}
        </>
      }
      columns={frame.columns}
      kind={set.kind}
      lead={
        <span className="flex min-h-(--size-control-md) min-w-0 items-center gap-2">
          <SetMark caption="written" kind={set.kind} number={number} />
        </span>
      }
      problems={problems.length > 0 ? problems : null}
      setId={set.setId}
      switcher={
        // eslint-disable-next-line jsx-a11y/label-has-associated-control -- the Checkbox inside is the control; the rule does not count its button as one
        <label className="flex min-h-(--size-control-md) cursor-pointer items-center gap-2 text-sm whitespace-nowrap text-text-primary has-disabled:cursor-not-allowed">
          <Checkbox
            aria-label={`${name} is a warm-up set`}
            checked={warmUp}
            disabled={onlyWorking}
            onCheckedChange={() => actions.onSwitch(inWeek)}
          />
          <span aria-hidden="true" className="@set-line:hidden">
            Warm-up
          </span>
        </label>
      }
    />
  );
}

type WeekSetsProps = {
  frame: Frame;
  week: ResolvedWeek;
  actions: WeekActions;
};

export function WeekSets({ frame, week, actions }: WeekSetsProps) {
  const planWeek = planWeekOf(frame, week.week);
  const hintId = useId();

  return (
    <>
      <p className="sr-only" id={hintId}>
        {MOVE_HINT}
      </p>
      <table
        aria-describedby={hintId}
        className="grid grid-cols-[minmax(0,1fr)]"
        role="table"
      >
        <caption className="sr-only">{`Week ${planWeek} sets`}</caption>
        <SetLineHeader columns={frame.columns} labels={headerLabels(frame)} />
        <tbody
          className="grid grid-cols-[minmax(0,1fr)] gap-y-2"
          role="rowgroup"
        >
          {numberedSets(week.sets).map(({ set, number }) => (
            <SetLineRow
              actions={actions}
              frame={frame}
              inWeek={{ week, set, number }}
              key={set.setId}
            />
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-x-2 gap-y-6 pt-2">
        <Button
          data-add="set"
          onClick={actions.onAddSet}
          size="xs"
          variant="ghost"
        >
          <Plus aria-hidden="true" />
          <span className="sr-only">{`Add a set to week ${planWeek}`}</span>
          <span aria-hidden="true">Set</span>
        </Button>
        {ProgramProgression.hasDifferentWorkingSets(week) && (
          <Button onClick={actions.onMatch} size="xs" variant="ghost">
            Apply to all working sets
            <span className="sr-only">{` of week ${planWeek}`}</span>
          </Button>
        )}
      </div>
    </>
  );
}
