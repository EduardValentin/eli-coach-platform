import { Tabs, TabsList, TabsTrigger } from "~/shared/design-system/tabs";

import type { ProgramView } from "./week-selection";

export const VIEW_LABELS: Record<ProgramView, string> = {
  training: "Training",
  nutrition: "Nutrition",
};

type ViewSwitchProps = {
  view: ProgramView;
  onChoose: (view: ProgramView) => void;
  /** The element that shows the chosen view, outside the switch; undefined while that element is empty. */
  controls: string | undefined;
};

export function ViewSwitch({ view, onChoose, controls }: ViewSwitchProps) {
  return (
    <Tabs
      onValueChange={(chosen) => onChoose(chosen as ProgramView)}
      value={view}
      variant="raised"
    >
      <TabsList aria-label="View">
        <TabsTrigger aria-controls={controls} value="training">
          {VIEW_LABELS.training}
        </TabsTrigger>
        <TabsTrigger aria-controls={controls} value="nutrition">
          {VIEW_LABELS.nutrition}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
