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
import { useDestructiveConfirm } from "./destructive-confirm";
import { useEditorAnnouncer } from "./editor-announcer";
import { restoredWeeksText } from "./restored-weeks";
import {
  FIRST_WEEK,
  weeklySetsOf,
  legendOf,
  planWeekOf,
  restoredPlanWeeks,
  setNameOf,
  weekValue,
  type WeeklySets,
  type SetGridProps,
  type WeekActions,
} from "./weekly-sets";
import { WeekSets } from "./set-grid-line";
import { WeekHeader } from "./set-grid-week";
import { usePendingFocus } from "./use-pending-focus";

/** The lead track holds a set's mark in its line and a week's label in its row, so both start their columns at the same place. */
const LEAD_TRACK = "[--set-lead-track:7rem]";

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
  const index = lines.indexOf(line);
  const onward =
    event.key === "ArrowUp"
      ? lines.slice(0, index).reverse()
      : lines.slice(index + 1);
  const target = onward
    .map((other) =>
      other.children[column]?.querySelector<HTMLElement>(LINE_CONTROL),
    )
    .find(Boolean);
  if (!target) return;
  event.preventDefault();
  target.focus();
}

/** What a reset takes out of the week: the values she typed and the sets she added, removed or switched. */
function weekChangeLines(row: ExerciseRow, week: number): string[] {
  const {
    typed = {},
    added = [],
    removed = [],
    switched = [],
  } = row.weekChanges?.[week] ?? {};
  const typedValueCount = Object.values(typed).flatMap((targets) =>
    Object.values(targets ?? {}).filter((value) => value !== undefined),
  ).length;
  const changes: [number, string][] = [
    [typedValueCount, counted(typedValueCount, "typed value")],
    [added.length, `${counted(added.length, "set")} added`],
    [removed.length, `${counted(removed.length, "set")} removed`],
    [switched.length, `${counted(switched.length, "set")} switched`],
  ];
  return changes.filter(([count]) => count > 0).map(([, line]) => line);
}

/** The set actions of each week, each handing focus to where the coach goes on and announcing what changed. */
function useWeekSetActions(
  weeklySets: WeeklySets,
  weekList: RefObject<HTMLUListElement | null>,
) {
  const { row, onChange } = weeklySets;
  const [weekEditing] = useState(
    () => new WeekEditing({ newId: newBuilderId }),
  );
  const [weekResets, setWeekResets] = useState<
    Readonly<Record<number, number>>
  >({});
  const announce = useEditorAnnouncer();
  const focusLater = usePendingFocus();
  const confirm = useDestructiveConfirm();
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
        ? restoredWeeksText(
            restoredPlanWeeks(weeklySets, next),
            weeklySets.firstPlanWeek,
          )
        : "";
    announce(restored ? `${message} ${restored}` : message);
  }

  function actionsFor(week: ResolvedWeek): WeekActions {
    const planWeek = planWeekOf(weeklySets, week.week);
    const workingCount = ProgramProgression.workingSetsOf(week).length;

    return {
      onAddSet() {
        onChange(weekEditing.withSetAdded(row, week.week, weeklySets.context));
        focusLater(lastWorkingSwitch(week.week));
        announce(
          `Set added to week ${planWeek}, ${counted(workingCount + 1, "working set")}.`,
        );
      },
      onMatch() {
        onChange(
          WeekEditing.withWorkingSetsMatched(
            row,
            week.week,
            weeklySets.context,
          ),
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
    const planWeek = planWeekOf(weeklySets, week);
    confirm.request({
      title: `Reset week ${planWeek} to what is suggested?`,
      confirmLabel: "Reset week",
      lines: weekChangeLines(row, week),
      apply() {
        setWeekResets((resets) => ({
          ...resets,
          [week]: (resets[week] ?? 0) + 1,
        }));
        changeWeek(
          week,
          WeekEditing.withWeekReset(row, week),
          `Week ${planWeek} back to suggested.`,
        );
      },
      focusAfterApply: () => inWeek(week, "button[data-week-toggle]")() ?? null,
    });
  }

  return {
    actionsFor,
    resetWeek,
    resetsOf: (week: number) => weekResets[week] ?? 0,
    confirmDialog: confirm.dialog,
  };
}

type WeekItemProps = {
  weeklySets: WeeklySets;
  week: ResolvedWeek;
  actions: WeekActions;
  resetKey: string;
  onReset: () => void;
};

function WeekItem({
  weeklySets,
  week,
  actions,
  resetKey,
  onReset,
}: WeekItemProps) {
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
      <WeekHeader weeklySets={weeklySets} onReset={onReset} week={week} />
      <DisclosureContent value={weekValue(week.week)}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-2 pt-2 pb-3">
          <WeekSets
            actions={actions}
            weeklySets={weeklySets}
            key={resetKey}
            week={week}
          />
        </div>
      </DisclosureContent>
    </li>
  );
}

export function SetGrid(props: SetGridProps) {
  const weeklySets = weeklySetsOf(props);
  const weekList = useRef<HTMLUListElement>(null);
  const { actionsFor, resetWeek, resetsOf, confirmDialog } = useWeekSetActions(
    weeklySets,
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
          {weeklySets.weeks.map((week) => (
            <WeekItem
              actions={actionsFor(week)}
              weeklySets={weeklySets}
              key={week.week}
              onReset={() => resetWeek(week.week)}
              resetKey={`${props.rowResets}-${resetsOf(week.week)}`}
              week={week}
            />
          ))}
        </ul>
      </TextDisclosureGroup>
      <p className={CAPTION_CLASS}>
        <ChangedMark className="mr-1.5 align-middle" placement="inline" />
        {legendOf(weeklySets)}
      </p>
      {confirmDialog}
    </div>
  );
}
