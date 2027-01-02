import { Plus } from "lucide-react";
import { useId, useRef, useState, type RefObject } from "react";

import { cn } from "~/shared/design-system/lib";
import { Button } from "~/shared/design-system/primitives";

import {
  MealFilling,
  MealTotals,
  MOST_EXTRAS_IN_A_PHASE,
  MOST_ITEMS_IN_A_MEAL,
  PhaseExtras,
  WEEKDAY_LABELS,
  type MealPlan,
  type PhaseExtra,
  type PlaceableNutrition,
  type PlacedAlternative,
  type PlacedItem,
  type PlacedRecipe,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import {
  CYCLE_PHASE_LABELS,
  formatCalories,
} from "~/bounded-contexts/programs/training-programs/ui/shared/program-view/nutrition-wording";
import {
  SidePanelFrame,
  type SidePanelPresentation,
} from "~/bounded-contexts/programs/training-programs/ui/shared/side-panel/side-panel-frame";

import {
  signedCalories,
  type AlternativesList,
  type MealPanelClient,
} from "./alternatives";
import { newBuilderId } from "./builder-editing";
import {
  AnnouncementRegion,
  useAnnouncement,
  useEditorAnnouncer,
} from "./editor-announcer";
import { MealAlternatives } from "./meal-alternatives";
import {
  MealTiles,
  PANEL_BODY_CLASS,
  PanelHeader,
  PlacedItemList,
} from "./meal-panel";
import { MealPicker } from "./meal-picker";
import { MealRow } from "./meal-row";
import { extrasTitle, type PhaseWeek } from "./phase-week";
import { extrasShare } from "./placing";
import { RemovalQuestion } from "./removal-question";
import { useMealRows } from "./use-meal-rows";
import { usePendingFocus } from "./use-pending-focus";

const phaseExtras = new PhaseExtras({ newId: newBuilderId });

const EVERY_DAY = `${WEEKDAY_LABELS.mon} – ${WEEKDAY_LABELS.sun}`;
const SUMMARY_ROW_CLASS = "flex justify-between gap-3 py-2";

type PhaseExtrasPanelProps = {
  phaseWeek: PhaseWeek;
  baseCalories: number | null;
  mealPlan: MealPlan;
  nutritionLibrary: PlaceableNutrition;
  client: MealPanelClient;
  presentation: SidePanelPresentation;
  /** Takes the focus when the panel opens, or shows the picker or the alternatives. */
  titleRef: RefObject<HTMLDivElement | null>;
  /** What a change to the meal plan ends elsewhere, said where she hears it. */
  changeNewsOf: (update: (current: MealPlan) => MealPlan) => string[];
  onChange: (update: (current: MealPlan) => MealPlan) => void;
  onClose: () => void;
};

type ExtrasView =
  | { kind: "list" }
  | { kind: "picker"; extraId: string }
  | { kind: "alternatives"; itemId: string; list: AlternativesList };

type ExtrasSummaryProps = Pick<
  PhaseExtrasPanelProps,
  "phaseWeek" | "baseCalories"
> & { caloriesInExtras: number };

function ExtrasSummary({
  phaseWeek: { phase, change, targets },
  baseCalories,
  caloriesInExtras,
}: ExtrasSummaryProps) {
  return (
    <dl className="rounded-control bg-surface-brand-soft px-3 py-1 text-sm text-text-primary">
      <div className={SUMMARY_ROW_CLASS}>
        <dt>Daily target</dt>
        <dd className="font-semibold tabular-nums">
          {`${formatCalories(targets.dailyCalories)} kcal`}
        </dd>
      </div>
      <div className={SUMMARY_ROW_CLASS}>
        <dt>Base week</dt>
        <dd className="tabular-nums">{`${formatCalories(baseCalories)} kcal`}</dd>
      </div>
      <div className={cn(SUMMARY_ROW_CLASS, "border-t border-border-subtle")}>
        <dt>{CYCLE_PHASE_LABELS[phase]}</dt>
        <dd className="tabular-nums">{signedCalories(change)}</dd>
      </div>
      <div className={SUMMARY_ROW_CLASS}>
        <dt>In extras</dt>
        <dd className="tabular-nums">
          {`${formatCalories(caloriesInExtras)} kcal`}
        </dd>
      </div>
    </dl>
  );
}

export function PhaseExtrasPanel({
  phaseWeek,
  baseCalories,
  mealPlan,
  nutritionLibrary,
  client,
  presentation,
  titleRef,
  changeNewsOf,
  onChange,
  onClose,
}: PhaseExtrasPanelProps) {
  const [view, setView] = useState<ExtrasView>({ kind: "list" });
  const announceOnPage = useEditorAnnouncer();
  const drawerAnnouncement = useAnnouncement();
  const focusLater = usePendingFocus();
  const headingId = useId();
  const list = useRef<HTMLUListElement>(null);
  const addExtraButton = useRef<HTMLButtonElement>(null);
  const { phase } = phaseWeek;
  const extras = PhaseExtras.of(mealPlan, phase);
  const isDrawer = presentation === "drawer";
  // A modal drawer hides the page's live region, so it speaks from its own while it is open.
  const announce = isDrawer ? drawerAnnouncement.announce : announceOnPage;
  const change: PhaseExtrasPanelProps["onChange"] = (update) => {
    changeNewsOf(update).forEach(announce);
    onChange(update);
  };

  function timeTaker(extraId: string, time: string): PhaseExtra | undefined {
    const extra = extras.find(({ id }) => id === extraId);

    return extra && PhaseExtras.takenBy(mealPlan, extra, time);
  }

  const extraRows = useMealRows({
    rows: list,
    title: titleRef,
    nameOf: (extraId) => extras.find(({ id }) => id === extraId)?.name,
    timeTaker,
    onClose,
  });
  const { askedRemovalOf, close, controlOf } = extraRows;

  function show(next: ExtrasView) {
    extraRows.dropQuestion();
    setView(next);
    focusLater(() => titleRef.current);
  }

  /** Back in the list, she is at the extra she left, not at the top. */
  function showExtra(extraId: string) {
    setView({ kind: "list" });
    focusLater(() => {
      const extra = list.current?.querySelector<HTMLElement>(
        `[data-extra-id="${extraId}"]`,
      );
      const resting =
        extra?.querySelector<HTMLElement>("[data-add-item]") ??
        extra?.querySelector<HTMLElement>("[data-item-id]:last-child input");
      resting?.scrollIntoView({ block: "nearest" });

      return resting;
    });
  }

  function add() {
    const result = phaseExtras.withNew(mealPlan, phase);
    if (!result) return;
    const { plan, added } = result;
    change(() => plan);
    focusLater(() => {
      const name = controlOf(added.id, "name");
      if (name instanceof HTMLInputElement) name.select();
      name?.scrollIntoView({ block: "nearest" });

      return name;
    });
    announce(`${added.name} added at ${added.time}`);
  }

  function retime(extra: PhaseExtra, time: string) {
    if (timeTaker(extra.id, time)) {
      extraRows.refuseTime(extra.id, time);

      return;
    }
    extraRows.forgetRefusedTime(extra.id);
    const order = PhaseExtras.of(
      PhaseExtras.retimed(mealPlan, extra.id, time),
      phase,
    ).findIndex(({ id }) => id === extra.id);
    change((current) => PhaseExtras.retimed(current, extra.id, time));
    extraRows.followRetimed(extra.id);
    if (order !== extras.indexOf(extra)) {
      announce(
        `${extra.name} moved to ${time}, extra ${order + 1} of ${extras.length}`,
      );
    }
  }

  function remove(extra: PhaseExtra) {
    const order = extras.indexOf(extra);
    const neighbour = extras[order + 1] ?? extras[order - 1];
    extraRows.dropQuestion();
    change((current) => PhaseExtras.without(current, extra.id));
    focusLater(() =>
      neighbour ? controlOf(neighbour.id, "name") : addExtraButton.current,
    );
    announce(`${extra.name} removed`);
  }

  function askOrRemove(extra: PhaseExtra) {
    if (extra.items.length === 0) remove(extra);
    else extraRows.askRemoval(extra.id);
  }

  function place(extra: PhaseExtra, item: PlacedItem) {
    change((current) => PhaseExtras.withItem(current, extra.id, item));
    showExtra(extra.id);
    announce(`${item.name} added`);
  }

  function addAlternative(to: PlacedRecipe, alternative: PlacedAlternative) {
    change((current) =>
      MealFilling.withAlternative(current, to.id, alternative),
    );
    announce(`${alternative.name} added as an alternative to ${to.name}`);
  }

  const header = { titleRef, headingId, presentation, onClose: close };

  function content() {
    if (view.kind === "picker") {
      const filled = extras.find(({ id }) => id === view.extraId);
      if (filled) {
        return (
          <>
            <PanelHeader
              {...header}
              title={`${filled.name} · ${filled.time}`}
            />
            <div className={PANEL_BODY_CLASS} key="picker">
              <MealPicker
                back={{
                  label: "Back to extras",
                  onBack: () => showExtra(filled.id),
                }}
                mealName={filled.name}
                nutritionLibrary={nutritionLibrary}
                onPlace={(item) => place(filled, item)}
                share={extrasShare(mealPlan, phaseWeek)}
              />
            </div>
          </>
        );
      }
    }

    if (view.kind === "alternatives") {
      const holder = extras.find(({ items }) =>
        items.some(({ id }) => id === view.itemId),
      );
      const original = holder?.items.find(({ id }) => id === view.itemId);
      if (holder && original?.kind === "recipe") {
        return (
          <>
            <PanelHeader {...header} title="Alternatives" />
            <div className={PANEL_BODY_CLASS} key="alternatives">
              <MealAlternatives
                client={client}
                list={view.list}
                meal={holder}
                nutritionLibrary={nutritionLibrary}
                onAdd={(alternative) => addAlternative(original, alternative)}
                onDone={() => showExtra(holder.id)}
                onList={(shown) => setView({ ...view, list: shown })}
                original={original}
              />
            </div>
          </>
        );
      }
    }

    return (
      <>
        <PanelHeader {...header} title={extrasTitle(phase)} />
        <div
          className={PANEL_BODY_CLASS}
          key="list"
          onKeyDown={extraRows.onRowsKeyDown}
          role="presentation"
        >
          <ExtrasSummary
            baseCalories={baseCalories}
            caloriesInExtras={MealTotals.ofExtras(mealPlan, phase).kcal}
            phaseWeek={phaseWeek}
          />
          {extras.length > 0 && (
            <ul aria-label="Extras" className="mt-6 grid gap-6" ref={list}>
              {extras.map((extra, position) => (
                <li
                  className={cn({
                    "border-t border-divider pt-6": position > 0,
                  })}
                  data-extra-id={extra.id}
                  key={extra.id}
                >
                  <MealRow
                    kind="phaseExtra"
                    meal={extra}
                    onOpenTimes={() => extraRows.forgetRefusedTime(extra.id)}
                    onRemove={() => askOrRemove(extra)}
                    onRemoveFocus={extraRows.onRemoveFocus}
                    onRename={(name) =>
                      change((current) =>
                        PhaseExtras.renamed(current, extra.id, name),
                      )
                    }
                    onRetime={(time) => retime(extra, time)}
                    removalQuestion={
                      askedRemovalOf === extra.id && (
                        <RemovalQuestion
                          confirmLabel="Remove extra"
                          consequence="The food it holds is removed too."
                          onCancel={() => extraRows.keep(extra.id)}
                          onConfirm={() => remove(extra)}
                          question={`Remove ${extra.name}?`}
                        />
                      )
                    }
                    takenBy={extraRows.takenBy(extra.id)}
                  />
                  <MealTiles macros={MealTotals.ofMeal(extra.items)} />
                  <dl className="mt-2 flex justify-between gap-3 border-b border-border-subtle py-3 text-sm text-text-primary">
                    <dt>Days</dt>
                    <dd>{EVERY_DAY}</dd>
                  </dl>
                  <PlacedItemList
                    announce={announce}
                    className="mt-4 grid gap-6"
                    focusAfterLast={() =>
                      list.current?.querySelector<HTMLElement>(
                        `[data-extra-id="${extra.id}"] [data-add-item]`,
                      )
                    }
                    label={`Recipes and foods of ${extra.name}`}
                    onChange={change}
                    onOpenAlternatives={(itemId, shown) =>
                      show({ kind: "alternatives", itemId, list: shown })
                    }
                    placed={extra.items}
                  />
                  <div className="mt-6">
                    {extra.items.length < MOST_ITEMS_IN_A_MEAL ? (
                      <Button
                        aria-label={`Add recipe or food to ${extra.name}`}
                        data-add-item
                        onClick={() =>
                          show({ kind: "picker", extraId: extra.id })
                        }
                        size="sm"
                        width="full"
                      >
                        <Plus aria-hidden="true" />
                        Add recipe or food
                      </Button>
                    ) : (
                      <p className="flex min-h-10 items-center justify-center text-center text-sm text-text-secondary">
                        {`This extra is full. It holds ${MOST_ITEMS_IN_A_MEAL} items at most.`}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div
            className={cn("mt-6 flex justify-center", {
              "border-t border-divider pt-4": extras.length > 0,
            })}
          >
            {extras.length < MOST_EXTRAS_IN_A_PHASE ? (
              <Button
                onClick={add}
                ref={addExtraButton}
                size="sm"
                variant="ghost-brand"
              >
                <Plus aria-hidden="true" />
                Add extra
              </Button>
            ) : (
              <p className="flex min-h-10 items-center text-center text-sm text-text-secondary">
                {`A phase holds ${MOST_EXTRAS_IN_A_PHASE} extras at most.`}
              </p>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <SidePanelFrame
      {...extraRows.frame}
      headingId={headingId}
      presentation={presentation}
      width="wide"
    >
      {isDrawer && <AnnouncementRegion message={drawerAnnouncement.message} />}
      {content()}
    </SidePanelFrame>
  );
}
