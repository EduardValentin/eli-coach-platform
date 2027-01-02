import { render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { useState } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
} from "react-router";
import { vi } from "vitest";

import { clientAction as ownFormulaAction } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formula";
import { clientAction as ownFormulasAction } from "~/bounded-contexts/programs/training-programs/adapters/inbound/http/coach/own-formulas";
import type { OwnFormulaView } from "~/bounded-contexts/programs/training-programs/public/own-formulas";
import { TRAINING_PROGRAMS_API_PATHS } from "~/bounded-contexts/programs/training-programs/public/paths";
import {
  DailyTargetsCalculation,
  type DailyTargets,
  type OwnFormulaCopy,
} from "~/bounded-contexts/programs/training-programs/public/program-editing";
import { DailyTargetsPage } from "~/bounded-contexts/programs/training-programs/ui/coach/program/daily-targets";
import { EditorAnnouncerProvider } from "~/bounded-contexts/programs/training-programs/ui/coach/program/editor-announcer";
import type { DraftView } from "~/bounded-contexts/programs/training-programs/ui/coach/program/use-builder-state";
import { frameworkModeAction } from "~/composition-root/test-support/framework-mode-action";

type OwnFormulasPageArrangement = {
  storedFormulas: () => OwnFormulaView[];
  facts?: Partial<DraftView["nutritionFacts"]>;
  chosen?: OwnFormulaCopy;
};

const MARA: DraftView["client"] = {
  clientId: "4f1f3a3e-6b0a-4f45-9a3c-1c3b2f0a5d11",
  firstName: "Mara",
  lastName: "Ionescu",
  gender: "female",
};

const FACTS: DraftView["nutritionFacts"] = {
  ageYears: 34,
  heightCm: 180,
  weightKg: 70.6,
  weightRecordedAt: "2026-11-20T08:00:00.000Z",
  activityLevel: "Active",
  healthFlags: {
    chronicCondition: false,
    chronicMedication: false,
    pregnant: false,
    postpartum: false,
    breastfeeding: false,
  },
  mealHabits: null,
};

const NO_CYCLE: DraftView["cycle"] = {
  cycleMode: null,
  lastPeriodStart: null,
  cycleLengthDays: null,
  today: "2026-11-22",
};

function targetsWith(
  facts: DraftView["nutritionFacts"],
  formula: OwnFormulaCopy,
): DailyTargets {
  const calculation = new DailyTargetsCalculation({
    ...facts,
    gender: MARA.gender,
  });

  return calculation.withOwnFormula(calculation.shown(undefined), formula);
}

/** Daily targets with the formula routes around it; its loader answers what the server holds. */
export async function renderOwnFormulasPage({
  storedFormulas,
  facts: knownFacts = {},
  chosen,
}: OwnFormulasPageArrangement) {
  const facts = { ...FACTS, ...knownFacts };
  const onChange = vi.fn<(targets: DailyTargets) => void>();

  function Page() {
    const { ownFormulas } = useLoaderData<{ ownFormulas: OwnFormulaView[] }>();
    const [stored, setStored] = useState(chosen && targetsWith(facts, chosen));

    return (
      <EditorAnnouncerProvider>
        <DailyTargetsPage
          client={MARA}
          cycle={NO_CYCLE}
          cyclePhases={undefined}
          facts={facts}
          newWeight={null}
          onChange={(targets) => {
            onChange(targets);
            setStored(targets);
          }}
          onCyclePhasesChange={vi.fn()}
          onDismissWeight={vi.fn()}
          ownFormulas={ownFormulas}
          stored={stored}
        />
      </EditorAnnouncerProvider>
    );
  }

  const router = createMemoryRouter([
    {
      Component: Page,
      loader: () => ({ ownFormulas: [...storedFormulas()] }),
      path: "/",
    },
    {
      action: frameworkModeAction(ownFormulasAction),
      path: TRAINING_PROGRAMS_API_PATHS.ownFormulas,
    },
    {
      action: frameworkModeAction(ownFormulaAction),
      path: TRAINING_PROGRAMS_API_PATHS.ownFormula,
    },
  ]);

  render(
    <MotionConfig reducedMotion="always">
      <RouterProvider router={router} />
    </MotionConfig>,
  );
  await screen.findByRole("heading", { level: 2, name: "Daily targets" });

  return { onChange, user: userEvent.setup() };
}

export function formulaSelect(): HTMLElement {
  return screen.getByRole("combobox", { name: "Formula" });
}

export async function chooseFormulaOption(user: UserEvent, option: string) {
  await user.click(formulaSelect());
  await user.click(await screen.findByRole("option", { name: option }));
}
