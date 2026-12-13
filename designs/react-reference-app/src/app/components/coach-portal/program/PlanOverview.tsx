import type { BuilderWeekDates } from '../../../services/builderWeekDates';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { RotateCcw } from 'lucide-react';
import type { Exercise } from '../../../context/TrainingContext';
import { BLOCK_TYPE_LABELS, type Block, type LevelHint, type ProgramContent, type Weekday } from '../../../domain/program';
import type { PlanUnderWay } from '../../../domain/programCalendar';
import { blockingMessage, missingBlockLine, placeRefusals, sequenceProblems, type BlockingCode, type RuleFinding } from '../../../domain/programRules';
import { suggestedBlocks } from '../../../domain/programSuggestions';
import { counted } from '../../../utils/counted';
import { Alert, AlertAction } from '../../ui/alert';
import { Button } from '../../ui/button';
import type { PlaceRepair } from './ProgramFindings';
import { usePlaceHeading } from './placeHeading';
import { PlanBlockList, type BlocksUpdate } from './PlanBlockList';
import { PlanTimeline } from '../../program-view/PlanTimeline';

type PlanOverviewProps = {
  content: ProgramContent;
  plan: PlanUnderWay;
  preferredWeekday: Weekday;
  place: PlaceRepair;
  level: LevelHint;
  library: readonly Exercise[];
  onChange: (update: BlocksUpdate) => void;
  onOpenBlock: (blockId: string) => void;
  onAddBlock: () => void;
  onUseSuggestion: () => void;
  settings: ReactNode;
  weekDates: BuilderWeekDates;
};

const CLIENT_OF_LEVEL: Record<LevelHint, string> = {
  beginner: 'a beginner client',
  intermediate: 'an intermediate client',
  advanced: 'an advanced client',
};

function SuggestionBanner({ level, onUse }: { level: LevelHint; onUse: () => void }) {
  const placeHeading = usePlaceHeading();
  const plan = suggestedBlocks(level)
    .map(block => `${BLOCK_TYPE_LABELS[block.type]} ${counted(block.weeks, 'week')}`)
    .join(' → ');
  return (
    <div data-parity="suggestion-banner" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-surface-base p-4">
      <p className="text-sm text-text-primary">{`Suggested for ${CLIENT_OF_LEVEL[level]}: ${plan}`}</p>
      <Button
        size="sm"
        onClick={() => {
          onUse();
          placeHeading.current?.focus();
        }}
      >
        Use suggestion
      </Button>
    </div>
  );
}

function problemsByBlock(problems: readonly RuleFinding<BlockingCode>[]): Map<string, RuleFinding<BlockingCode>[]> {
  const byBlock = new Map<string, RuleFinding<BlockingCode>[]>();
  for (const problem of problems) {
    if (problem.blockId) byBlock.set(problem.blockId, [...(byBlock.get(problem.blockId) ?? []), problem]);
  }
  return byBlock;
}

function PlaceAlert({ refusals, place }: { refusals: readonly RuleFinding<BlockingCode>[]; place: PlaceRepair }) {
  const placeHeading = usePlaceHeading();
  const missing = refusals.filter(refusal => refusal.code === 'started-block-missing');
  function restore() {
    flushSync(place.onRestore);
    placeHeading.current?.focus();
  }
  return (
    <Alert
      data-parity="place-alert"
      action={
        <AlertAction onClick={restore}>
          <RotateCcw aria-hidden="true" />
          Restore started blocks
        </AlertAction>
      }
    >
      <p>{`This draft would move ${place.clientName} from where ${place.pronouns.subject.lower} ${place.pronouns.subject.isVerb} in the plan.`}</p>
      {missing.map(refusal => (
        <p key={refusal.blockId} className="font-normal">
          {missingBlockLine(refusal)}
        </p>
      ))}
    </Alert>
  );
}

export function PlanOverview({ content, plan, preferredWeekday, place, level, library, onChange, onOpenBlock, onAddBlock, onUseSuggestion, settings, weekDates }: PlanOverviewProps) {
  const { blocks } = content.plan;
  const { publishedBlocks, dayOne, today } = plan;
  const refusals = placeRefusals(plan);

  return (
    <section data-parity-root="PlanOverview" className="grid grid-cols-1 gap-6">
      <div data-parity="plan-overview-settings" className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <h2 className="sr-only">Plan overview</h2>
        {settings}
      </div>
      {blocks.length === 0 ? (
        <SuggestionBanner level={level} onUse={onUseSuggestion} />
      ) : (
        <>
          <PlanTimeline
            blocks={blocks}
            publishedBlocks={publishedBlocks}
            dayOne={dayOne}
            preferredWeekday={preferredWeekday}
            today={today}
            weekAction={{ kind: 'open-block', onOpen: blockIndex => onOpenBlock(blocks[blockIndex].id), dates: weekDates }}
          />
          {refusals.length > 0 && <PlaceAlert refusals={refusals} place={place} />}
          <PlanBlockList
            plan={plan}
            clientName={place.clientName}
            pronouns={place.pronouns}
            problems={problemsByBlock([...sequenceProblems(blocks), ...refusals])}
            deload={{ level, library }}
            onChange={onChange}
            onOpenBlock={onOpenBlock}
            onAddBlock={onAddBlock}
          />
        </>
      )}
    </section>
  );
}
