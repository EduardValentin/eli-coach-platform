import { useRef, useState, type KeyboardEvent, type RefObject } from "react";

import { CAPTION_CLASS, cn } from "~/shared/design-system/lib";

import {
  ProgramProgression,
  WeekEditing,
  type ExerciseRow,
  type ResolvedWeek,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { counted } from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/program-view";
import {
  DisclosureContent,
  TextDisclosureGroup,
  useDisclosureOpen,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/text-disclosure";

import { newBuilderId } from "./builder-editing";
import { ChangedMark } from "./changed-mark";
import { useEditorAnnouncer } from "./editor-announcer";
import { restoredWeeksText } from "./restored-weeks";
import {
  FIRST_WEEK,
  frameOf,
  LEAD_TRACK,
  legendOf,
  planWeekOf,
  restoredPlanWeeks,
  setNameOf,
  weekValue,
  type Frame,
  type SetGridProps,
  type WeekActions,
} from "./set-grid-frame";
import { WeekSets } from "./set-grid-line";
import { WeekHeader } from "./set-grid-week";
import { usePendingFocus } from "./use-pending-focus";

const LINE_CONTROL = "input:not(:disabled), button:not(:disabled)";

/** Arrow Up and Down move to the same column in the set above or below, across open weeks, from a field, the warm-up switch or Remove. */
function moveBetweenLines(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
  const control = event.target;
  if (!(control instanceof HTMLElement) || !control.matches("input, button")) {
    return;
  }
  const cell = control.closest("td");
  const line = cell?.parentElement;
  if (!cell || !line) return;
  const lines = Array.from(event.currentTarget.querySelectorAll("tbody > tr"));
  if (!lines.includes(line)) return;
  const column = Array.from(line.children).indexOf(cell);
  const step = event.key === "ArrowUp" ? -1 : 1;
  for (
    let index = lines.indexOf(line) + step;
    index >= 0 && index < lines.length;
    index += step
  ) {
    const target =
      lines[index].children[column]?.querySelector<HTMLElement>(LINE_CONTROL);
    if (target) {
      event.preventDefault();
      target.focus();
      return;
    }
  }
}

/** The set actions of each week, each handing focus to where the coach goes on and announcing what changed. */
function useWeekSetActions(
  frame: Frame,
  weekList: RefObject<HTMLUListElement | null>,
) {
  const { row, onChange } = frame;
  const [weekEditing] = useState(
    () => new WeekEditing({ newId: newBuilderId }),
  );
  const [weekResets, setWeekResets] = useState<
    Readonly<Record<number, number>>
  >({});
  const announce = useEditorAnnouncer();
  const focusLater = usePendingFocus();
  const inWeek = (week: number, selector: string) => () =>
    weekList.current?.querySelector<HTMLElement>(
      `li[data-week="${week}"] ${selector}`,
    );
  const lastWorkingSwitch = (week: number) => () =>
    Array.from(
      weekList.current?.querySelectorAll<HTMLElement>(
        `li[data-week="${week}"] tr[data-kind="working"]`,
      ) ?? [],
    )
      .at(-1)
      ?.querySelector<HTMLElement>('[role="checkbox"]');

  function changeWeek(week: number, next: ExerciseRow, message: string) {
    onChange(next);
    const restored =
      week === FIRST_WEEK
        ? restoredWeeksText(restoredPlanWeeks(frame, next), frame.firstPlanWeek)
        : "";
    announce(restored ? `${message} ${restored}` : message);
  }

  function actionsFor(week: ResolvedWeek): WeekActions {
    const planWeek = planWeekOf(frame, week.week);
    const workingCount = ProgramProgression.workingSetsOf(week).length;

    return {
      onAddSet() {
        onChange(weekEditing.withSetAdded(row, week.week, frame.context));
        focusLater(lastWorkingSwitch(week.week));
        announce(
          `Set added to week ${planWeek}, ${counted(workingCount + 1, "working set")}.`,
        );
      },
      onMatch() {
        onChange(
          WeekEditing.withWorkingSetsMatched(row, week.week, frame.context),
        );
        focusLater(inWeek(week.week, 'button[data-add="set"]'));
        announce(`Week ${planWeek}: every working set now matches set 1.`);
      },
      onSwitch(switched) {
        const becomes =
          switched.set.kind === "warm-up" ? "a working set" : "a warm-up set";
        focusLater(
          inWeek(
            week.week,
            `tr[data-set-id="${switched.set.setId}"] [role="checkbox"]`,
          ),
        );
        changeWeek(
          week.week,
          WeekEditing.withSetSwitched(row, {
            week: week.week,
            setId: switched.set.setId,
          }),
          `Week ${planWeek} ${setNameOf(switched)} is now ${becomes}.`,
        );
      },
      onRemove(removed) {
        const lines = week.sets.map((set) => set.setId);
        const index = lines.indexOf(removed.set.setId);
        const neighbours = [
          ...lines.slice(index + 1),
          ...lines.slice(0, index).reverse(),
        ];
        focusLater(() => {
          const removeButtons = neighbours.map((setId) =>
            inWeek(
              week.week,
              `tr[data-set-id="${setId}"] button[aria-label^="Remove"]`,
            )(),
          );

          return (
            removeButtons.find(Boolean) ??
            inWeek(week.week, 'button[data-add="set"]')()
          );
        });
        const setName = setNameOf(removed).replace(/^./, (letter) =>
          letter.toUpperCase(),
        );
        changeWeek(
          week.week,
          WeekEditing.withSetRemoved(row, {
            week: week.week,
            setId: removed.set.setId,
          }),
          `${setName} removed from week ${planWeek}.`,
        );
      },
    };
  }

  function resetWeek(week: number) {
    setWeekResets((resets) => ({
      ...resets,
      [week]: (resets[week] ?? 0) + 1,
    }));
    focusLater(inWeek(week, "button[data-week-toggle]"));
    changeWeek(
      week,
      WeekEditing.withWeekReset(row, week),
      `Week ${planWeekOf(frame, week)} back to suggested.`,
    );
  }

  return {
    actionsFor,
    resetWeek,
    resetsOf: (week: number) => weekResets[week] ?? 0,
  };
}

/** `resets` changes with every reset that reaches the week, which clears text its fields refused. */
type WeekItemProps = {
  frame: Frame;
  week: ResolvedWeek;
  actions: WeekActions;
  resets: string;
  onReset: () => void;
};

function WeekItem({ frame, week, actions, resets, onReset }: WeekItemProps) {
  const open = useDisclosureOpen(weekValue(week.week));
  const previousOpen = useDisclosureOpen(weekValue(week.week - 1));

  return (
    <li
      className={cn("-mx-2 py-1", {
        "border-t border-border-subtle":
          week.week !== FIRST_WEEK && !open && !previousOpen,
        "my-1 rounded-field bg-surface-base ring-1 ring-border-subtle": open,
      })}
      data-week={week.week}
    >
      <WeekHeader frame={frame} onReset={onReset} week={week} />
      <DisclosureContent value={weekValue(week.week)}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-2 pt-2 pb-3">
          <WeekSets actions={actions} frame={frame} key={resets} week={week} />
        </div>
      </DisclosureContent>
    </li>
  );
}

export function SetGrid(props: SetGridProps) {
  const frame = frameOf(props);
  const weekList = useRef<HTMLUListElement>(null);
  const { actionsFor, resetWeek, resetsOf } = useWeekSetActions(
    frame,
    weekList,
  );

  return (
    <div
      className={cn(
        "@container grid grid-cols-[minmax(0,1fr)] gap-3",
        LEAD_TRACK,
      )}
    >
      <TextDisclosureGroup type="multiple">
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrows move between the fields of the open weeks; every control keeps its own keyboard path */}
        <ul
          aria-label={`Sets for ${props.exerciseName}, week by week`}
          className="grid grid-cols-[minmax(0,1fr)]"
          onKeyDown={moveBetweenLines}
          ref={weekList}
        >
          {frame.weeks.map((week) => (
            <WeekItem
              actions={actionsFor(week)}
              frame={frame}
              key={week.week}
              onReset={() => resetWeek(week.week)}
              resets={`${props.rowResets}-${resetsOf(week.week)}`}
              week={week}
            />
          ))}
        </ul>
      </TextDisclosureGroup>
      <p className={CAPTION_CLASS}>
        <ChangedMark className="mr-1.5 align-middle" placement="inline" />
        {legendOf(frame)}
      </p>
    </div>
  );
}
