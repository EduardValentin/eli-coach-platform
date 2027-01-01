import { Tabs, TabsList, TabsTrigger } from "~/shared/design-system/tabs";

import type { ProgramView } from "./week-selection";

type ViewSwitchProps = {
  view: ProgramView;
  onChoose: (view: ProgramView) => void;
  /** The element that shows the chosen view, which sits outside the switch. */
  controls: string;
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
          Training
        </TabsTrigger>
        <TabsTrigger aria-controls={controls} value="nutrition">
          Nutrition
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
