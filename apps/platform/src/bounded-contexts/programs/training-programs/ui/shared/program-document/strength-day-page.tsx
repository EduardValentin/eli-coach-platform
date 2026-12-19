import { Fragment, type ReactNode } from "react";

import type { DocumentWording } from "~/bounded-contexts/programs/training-programs/public/document-wording-sheet";
import { useDocumentWording } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/document-wording";
import {
  SessionEditing,
  type WeekRow,
  type WeekSession,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  cn,
  DOCUMENT_EYEBROW_CLASS,
  DOCUMENT_HEAD_CLASS,
  DOCUMENT_NOTE_CLASS,
  DOCUMENT_TERM_CLASS,
  DOCUMENT_VALUE_CLASS,
} from "~/shared/design-system/lib";
import { linkVariants } from "~/shared/design-system/primitives";

import { PositionBadge } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/position-badge";
import {
  exerciseNameOf,
  repsUnit,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  routineItems,
  type RoutineItem,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/routine-list";
import {
  coolDownAmount,
  shownSwapsOf,
  warmUpAmount,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/session-exercise-details";
import { SetRows } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/set-table";
import {
  GROUP_BRACKET_CLASS,
  SupersetDescription,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/superset-group";
import {
  rowRestAndTechnique,
  type RowPlace,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/targets";
import type { WeekView } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-view";
import { dayDateText } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/week-wording";

import { DayPage } from "./day-page";
import type { DocumentReading } from "./document-reading";
import {
  dayPageAnchor,
  loggedRows,
  type PrintedDay,
  type SessionDay,
} from "./document-weeks";
import { ExerciseLink } from "./exercise-links";
import { LOG_SURFACE_CLASS, WriteInCell } from "./write-in-cell";

const LOG_HEAD_CLASS = cn(
  DOCUMENT_HEAD_CLASS,
  "border-b border-table-rule px-1.5 pt-0 pb-[0.5mm] text-left align-bottom",
);

type ExerciseLibrary = DocumentReading["exercisesById"];

const DOCUMENT_SET_COLUMNS = {
  set: "w-[3.2em]",
  reps: "w-[9em]",
  rir: "w-[4.4em]",
  weight: "w-[5em]",
} as const;

function DocumentRoutine({
  title,
  items,
}: {
  title: string;
  items: readonly RoutineItem[];
}) {
  if (items.length === 0) return null;

  return (
    <section className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5 bg-surface-subtle px-3 py-2 print:py-1.5">
      <h5 className={DOCUMENT_EYEBROW_CLASS}>{title}</h5>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-document-table text-text-primary">
        {items.map((item) => (
          <li className="flex flex-wrap items-baseline gap-x-2" key={item.key}>
            {item.name}
            {item.amount}
          </li>
        ))}
      </ul>
    </section>
  );
}

function linkedName(exercisesById: ExerciseLibrary) {
  return (item: { exerciseId: string }) => (
    <ExerciseLink exerciseId={item.exerciseId} exercisesById={exercisesById} />
  );
}

type RoutineSource = {
  exercisesById: ExerciseLibrary;
  session: WeekSession;
  wording: DocumentWording;
};

function warmUpItems({
  exercisesById,
  session,
  wording,
}: RoutineSource): RoutineItem[] {
  return routineItems(session.warmUp.items, {
    exercisesById,
    nameOf: linkedName(exercisesById),
    amountOf: (item, exercise) => warmUpAmount(item, exercise, wording),
    size: "document",
  });
}

function coolDownItems({
  exercisesById,
  session,
  wording,
}: RoutineSource): RoutineItem[] {
  if (!session.coolDown.enabled) return [];

  return routineItems(session.coolDown.items, {
    exercisesById,
    nameOf: linkedName(exercisesById),
    amountOf: (item, exercise) => coolDownAmount(item, exercise, wording),
    size: "document",
  });
}

function tailoredCue(row: WeekRow): string {
  return row.touched.includes("cues") ? row.cues.trim() : "";
}

type RowPart = {
  exercisesById: ExerciseLibrary;
  row: WeekRow;
  place: RowPlace;
};

function ExerciseNote({ exercisesById, row, place }: RowPart) {
  const wording = useDocumentWording();
  const swaps = shownSwapsOf(row, (id) => exercisesById.get(id)).map(
    (swap) => swap.id,
  );
  const targets: ReactNode[] = rowRestAndTechnique(row, place, wording).map(
    (target) => (
      <>
        {`${target.term} `}
        <span className={DOCUMENT_VALUE_CLASS}>{target.value}</span>
      </>
    ),
  );
  const swapList: ReactNode[] =
    swaps.length > 0
      ? [
          <>
            {wording.strengthDay.swapsLead}
            {swaps.map((id, index) => (
              <Fragment key={id}>
                {index > 0 && ", "}
                <ExerciseLink exerciseId={id} exercisesById={exercisesById} />
              </Fragment>
            ))}
          </>,
        ]
      : [];
  const parts = [...targets, ...swapList];
  if (parts.length === 0) return null;

  return (
    <span className={DOCUMENT_NOTE_CLASS}>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && " · "}
          {part}
        </Fragment>
      ))}
    </span>
  );
}

type ExerciseRowProps = RowPart & { session: WeekSession; span: number };

function ExerciseRow({
  exercisesById,
  session,
  row,
  place,
  span,
}: ExerciseRowProps) {
  const cue = tailoredCue(row);
  const custom = row.progression.kind === "custom" ? row.progression.text : "";
  const { strengthDay } = useDocumentWording();

  return (
    <tr>
      <th
        className={cn(
          "h-12 px-1.5 pt-3 pb-1 text-left align-bottom font-normal print:h-auto print:pt-[2mm] print:pb-[0.8mm]",
          { [GROUP_BRACKET_CLASS]: place === "in-superset" },
        )}
        colSpan={span}
        scope={place === "alone" ? "rowgroup" : "row"}
      >
        <span className="flex flex-wrap items-baseline gap-x-[0.9em] gap-y-0.5">
          <span className="inline-flex items-baseline gap-2">
            <PositionBadge
              label={SessionEditing.positionLabel(session, row)}
              size="document"
            />
            <ExerciseLink
              className={cn(DOCUMENT_TERM_CLASS, "relative hit-area-above")}
              exerciseId={row.exerciseId}
              exercisesById={exercisesById}
            />
          </span>
          <ExerciseNote exercisesById={exercisesById} place={place} row={row} />
        </span>
        {(cue || custom) && (
          <span
            className={cn(
              DOCUMENT_NOTE_CLASS,
              "mt-0.5 block max-w-measure pl-[2.2em]",
            )}
          >
            {cue && <span className="block">{cue}</span>}
            {custom && (
              <span className="block">
                <strong className="font-semibold">
                  {strengthDay.progressionLead}
                </strong>{" "}
                {custom}
              </span>
            )}
          </span>
        )}
      </th>
    </tr>
  );
}

const LOG_CELLS = (
  <>
    <td aria-hidden="true" className="phone:hidden" />
    <WriteInCell as="td" kind="entry" />
  </>
);

type LogColumns = { weight: "shown" | "none"; span: number };

type ExerciseUnitProps = {
  exercisesById: ExerciseLibrary;
  session: WeekSession;
  rows: readonly WeekRow[];
  columns: LogColumns;
};

function ExerciseUnit({
  exercisesById,
  session,
  rows,
  columns,
}: ExerciseUnitProps) {
  const place: RowPlace = rows.length > 1 ? "in-superset" : "alone";
  const wording = useDocumentWording();

  return (
    <tbody>
      {place === "in-superset" && (
        <tr>
          <td
            className="px-1.5 pt-3 pb-0.5 print:pt-[2.5mm]"
            colSpan={columns.span}
          >
            <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <span className={DOCUMENT_EYEBROW_CLASS}>Superset</span>
              <span className={DOCUMENT_NOTE_CLASS}>
                <SupersetDescription
                  labels={rows.map((row) =>
                    SessionEditing.positionLabel(session, row),
                  )}
                  restSeconds={rows[rows.length - 1].restSeconds}
                />
              </span>
            </span>
          </td>
        </tr>
      )}
      {rows.map((row) => {
        const exercise = exercisesById.get(row.exerciseId);

        return (
          <Fragment key={row.id}>
            <ExerciseRow
              exercisesById={exercisesById}
              place={place}
              row={row}
              session={session}
              span={columns.span}
            />
            <SetRows
              exerciseName={exerciseNameOf(exercise, wording)}
              group={place === "in-superset" ? "superset" : "single"}
              sets={row.sets}
              size="document"
              trailing={LOG_CELLS}
              unit={repsUnit(exercise, "implied", wording)}
              weight={columns.weight}
            />
          </Fragment>
        );
      })}
    </tbody>
  );
}

type LogKind = "finding-weights" | "weight-reps";

function logHeadOf(
  log: LogKind,
  strengthDay: DocumentWording["strengthDay"],
): string {
  return log === "finding-weights"
    ? strengthDay.logFindingWeights
    : strengthDay.logWeightReps;
}

type SessionLogProps = {
  exercisesById: ExerciseLibrary;
  session: WeekSession;
  log: LogKind;
};

function SessionLog({ exercisesById, session, log }: SessionLogProps) {
  const rows = loggedRows(session);
  const { strengthDay } = useDocumentWording();
  const weight = rows.some((row) =>
    row.sets.some((set) => set.weightKg !== undefined),
  )
    ? "shown"
    : "none";
  const heads = [
    strengthDay.heads.set,
    strengthDay.heads.reps,
    "RIR",
    ...(weight === "shown" ? [strengthDay.heads.weight] : []),
  ];
  const columns: LogColumns = { weight, span: heads.length + 2 };

  return (
    <table
      aria-label={strengthDay.tableLabel(session.name)}
      className="w-full border-separate border-spacing-0 text-document-table text-text-primary sheet:table-fixed"
    >
      <colgroup>
        <col className={DOCUMENT_SET_COLUMNS.set} />
        <col className={DOCUMENT_SET_COLUMNS.reps} />
        <col className={DOCUMENT_SET_COLUMNS.rir} />
        {weight === "shown" && <col className={DOCUMENT_SET_COLUMNS.weight} />}
        <col className="w-[5mm] phone:hidden" />
        <col className="phone:hidden" />
      </colgroup>
      <thead>
        <tr>
          {heads.map((head) => (
            <th className={LOG_HEAD_CLASS} key={head} scope="col">
              {head}
            </th>
          ))}
          <td aria-hidden="true" className="phone:hidden" />
          <th
            aria-hidden="true"
            className={cn(
              LOG_HEAD_CLASS,
              LOG_SURFACE_CLASS,
              "rounded-t-tile py-[0.8mm] pl-[0.6em]",
            )}
            scope="col"
          >
            {logHeadOf(log, strengthDay)}
          </th>
        </tr>
      </thead>
      {SessionEditing.sessionUnits({ rows }).map((unit) => (
        <ExerciseUnit
          columns={columns}
          exercisesById={exercisesById}
          key={unit.key}
          rows={unit.rows}
          session={session}
        />
      ))}
    </table>
  );
}

function SameSetsLine({ day }: { day: PrintedDay }) {
  const { dates, strengthDay } = useDocumentWording();
  const { before, linked, after } = strengthDay.sameSetsAs(
    dayDateText(day.day, dates),
  );

  return (
    <p className="text-base text-text-primary sheet:hidden">
      {before}
      <a
        className={cn(
          linkVariants({ variant: "underlined", reach: "touch" }),
          "font-medium",
        )}
        href={`#${dayPageAnchor(day.week, day.day)}`}
      >
        {linked}
      </a>
      {after}
    </p>
  );
}

type StrengthDayPageProps = {
  reading: DocumentReading;
  week: WeekView;
  day: SessionDay;
  sameSetsAs: PrintedDay | null;
};

/** On a phone a day at the same sets as an earlier week's points there instead of repeating its table; print always shows the table. */
export function StrengthDayPage({
  reading,
  week,
  day,
  sameSetsAs,
}: StrengthDayPageProps) {
  const { session } = day.plan;
  const { exercisesById } = reading;
  const wording = useDocumentWording();
  const { strengthDay } = wording;

  return (
    <DayPage day={day} rhythm="tight" week={week}>
      <div
        className={cn("space-y-document-tight", {
          "phone:hidden": sameSetsAs !== null,
        })}
      >
        <DocumentRoutine
          items={warmUpItems({ exercisesById, session, wording })}
          title={strengthDay.warmUp}
        />
        <SessionLog
          exercisesById={exercisesById}
          log={week.calibration ? "finding-weights" : "weight-reps"}
          session={session}
        />
        <DocumentRoutine
          items={coolDownItems({ exercisesById, session, wording })}
          title={strengthDay.coolDown}
        />
      </div>
      {sameSetsAs && <SameSetsLine day={sameSetsAs} />}
    </DayPage>
  );
}
