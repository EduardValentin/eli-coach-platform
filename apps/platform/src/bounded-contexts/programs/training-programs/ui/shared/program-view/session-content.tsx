import { Info } from "lucide-react";

import {
  SessionEditing,
  templateText,
  type SlotUnit,
  type WeekRow,
  type WeekSession,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { cn } from "~/shared/design-system/lib";

import { useOpenExerciseDetail } from "./exercise-detail-content";
import { ExerciseNameButton } from "./exercise-name-button";
import { PositionBadge } from "./position-badge";
import { repsSuffix } from "./program-view";
import { RoutineList, routineItems, type RoutineItem } from "./routine-list";
import {
  coolDownAmount,
  coolDownExerciseDetail,
  rowExerciseDetail,
  warmUpAmount,
  warmUpExerciseDetail,
} from "./session-exercise-details";
import { SetTable, TABLE_BESIDE_CLASS } from "./set-table";
import { SupersetDescription, SupersetGroup } from "./superset-group";
import { SwapListPanel, SwapListTrigger } from "./swap-list";
import { rowRestAndTechnique, type RowPlace } from "./targets";
import { TargetsSummary } from "./targets-summary";
import {
  TextDisclosureGroup,
  TextDisclosurePanel,
  TextDisclosureTrigger,
} from "./text-disclosure";
import { parseTemplate, plainText } from "./program-text";
import { Emphasised, TemplateBody } from "./text-parts";
import type { DayContext } from "./day-context";

/** The lead-in of a coach's own progression rule. */
const CUSTOM_PROGRESSION_LEAD = "How to progress.";

const WARM_UP_TEXT = "warm-up";

const UNIT_CLASS =
  "border-t border-border-subtle p-4 first:border-t-0 @3xl:px-6 @3xl:py-5";

type SessionPart = { session: WeekSession; context: DayContext };

/** The standard progression guide as one plain paragraph, for the detail of a row on the standard rule. */
function progressionGuide({ reading }: DayContext): string {
  return parseTemplate(templateText("progression", reading.language))
    .paragraphs.map((paragraph) => plainText(paragraph.body))
    .join(" ");
}

function WarmUp({ session, context }: SessionPart) {
  const { warmUp } = context.texts;
  const hasText = warmUp.length > 0;
  const items = routineItems(session.warmUp.items, {
    exercisesById: context.reading.exercisesById,
    nameOf: (item, exercise) => (
      <ExerciseNameButton
        detail={warmUpExerciseDetail(item, exercise)}
        exercise={exercise}
        weight="medium"
      />
    ),
    amountOf: warmUpAmount,
  });

  return (
    <TextDisclosureGroup>
      <RoutineList
        action={
          hasText && (
            <TextDisclosureTrigger value={WARM_UP_TEXT}>
              How to warm up
            </TextDisclosureTrigger>
          )
        }
        items={items}
        panel={
          hasText ? (
            <TextDisclosurePanel
              headingLevel="h4"
              host="subtle"
              parts={warmUp}
              value={WARM_UP_TEXT}
            />
          ) : undefined
        }
        title="Warm-up"
      />
    </TextDisclosureGroup>
  );
}

function coolDownItems({ session, context }: SessionPart): RoutineItem[] {
  if (!session.coolDown.enabled) return [];

  return routineItems(session.coolDown.items, {
    exercisesById: context.reading.exercisesById,
    nameOf: (item, exercise) => (
      <ExerciseNameButton
        detail={coolDownExerciseDetail(item, exercise)}
        exercise={exercise}
        weight="medium"
      />
    ),
    amountOf: coolDownAmount,
  });
}

type ExerciseBlockProps = SessionPart & { row: WeekRow; place: RowPlace };

function ExerciseBlock({ session, row, context, place }: ExerciseBlockProps) {
  const openDetail = useOpenExerciseDetail();
  const { exercisesById } = context.reading;
  const exercise = exercisesById.get(row.exerciseId);
  const detail = rowExerciseDetail({
    session,
    row,
    progression:
      row.progression.kind === "custom"
        ? row.progression.text
        : progressionGuide(context),
    findExercise: (id) => exercisesById.get(id),
  });
  const name = exercise?.name ?? "Exercise removed";
  const swaps = detail?.swaps ?? [];

  return (
    <TextDisclosureGroup>
      <article
        className={cn(
          "grid grid-cols-1 gap-x-8 gap-y-1 @3xl:grid-rows-[auto_1fr]",
          TABLE_BESIDE_CLASS,
        )}
        data-parity="exercise"
      >
        <div className="@3xl:col-start-1 @3xl:row-start-1">
          <div className="flex items-center gap-2.5">
            <PositionBadge label={SessionEditing.positionLabel(session, row)} />
            <h4 className="min-w-0">
              <ExerciseNameButton detail={detail} exercise={exercise} />
            </h4>
          </div>
          <div className="mt-4 flex min-h-8 flex-wrap items-center empty:hidden">
            <TargetsSummary items={rowRestAndTechnique(row, place)} size="sm" />
            {swaps.length > 0 && (
              <SwapListTrigger count={swaps.length} exerciseName={name} />
            )}
          </div>
          {row.progression.kind === "custom" && row.progression.text && (
            <p className="mt-1.5 max-w-prose text-base text-text-secondary">
              <strong className="font-semibold text-text-primary">
                {CUSTOM_PROGRESSION_LEAD}
              </strong>{" "}
              {row.progression.text}
            </p>
          )}
        </div>
        <div className="self-start @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1">
          <SetTable
            exerciseName={name}
            sets={row.sets}
            unit={repsSuffix(exercise).trim()}
          />
        </div>
        {detail && swaps.length > 0 && (
          <div className="@3xl:col-start-1 @3xl:row-start-2">
            <SwapListPanel
              actionFor={(swap) => ({
                kind: "open",
                onOpen: (opener) => openDetail(detail, opener, swap),
              })}
              exerciseName={name}
              note={`Same sets, reps and RIR as ${name}.`}
              swaps={swaps}
            />
          </div>
        )}
      </article>
    </TextDisclosureGroup>
  );
}

function SessionUnit({
  unit: { rows },
  session,
  context,
}: SessionPart & { unit: SlotUnit<WeekRow> }) {
  if (rows.length === 1) {
    return (
      <ExerciseBlock
        context={context}
        place="alone"
        row={rows[0]}
        session={session}
      />
    );
  }

  return (
    <SupersetGroup
      description={
        <SupersetDescription
          labels={rows.map((row) => SessionEditing.positionLabel(session, row))}
          restSeconds={rows[rows.length - 1].restSeconds}
        />
      }
    >
      {rows.map((row) => (
        <li key={row.id}>
          <ExerciseBlock
            context={context}
            place="in-superset"
            row={row}
            session={session}
          />
        </li>
      ))}
    </SupersetGroup>
  );
}

/** A session at the week being read: the calibration note, the warm-up, its exercises in units and the cool-down. */
export function SessionContent({ session, context }: SessionPart) {
  const units = SessionEditing.sessionUnits(session);
  const calibrationText = context.week.calibration
    ? templateText("calibration", context.reading.language)
    : "";
  const coolDownNote = context.texts.coolDown;

  return (
    <>
      {calibrationText && (
        <p className="flex items-start gap-3 border-b border-border-subtle bg-surface-subtle px-4 py-3 text-sm leading-relaxed text-text-primary @3xl:px-6">
          <Info
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-text-secondary"
          />
          <span>
            <Emphasised text={calibrationText} />
          </span>
        </p>
      )}
      <WarmUp context={context} session={session} />
      {units.length > 0 && (
        <ol className="border-t border-border-subtle first:border-t-0">
          {units.map((unit) => (
            <li className={UNIT_CLASS} key={unit.key}>
              <SessionUnit context={context} session={session} unit={unit} />
            </li>
          ))}
        </ol>
      )}
      <div className="border-t border-border-subtle empty:hidden">
        <RoutineList
          items={coolDownItems({ session, context })}
          note={
            coolDownNote.length > 0 && (
              <TemplateBody
                className="text-sm text-text-secondary"
                paragraphs={coolDownNote}
              />
            )
          }
          title="Cool-down"
        />
      </div>
    </>
  );
}
