import { useId } from 'react';
import { Info } from 'lucide-react';
import type { LevelHint, Program, ProgramLanguage } from '../../../domain/program';
import { IconHint } from '../../IconHint';
import { Label } from '../../ui/label';
import { OptionSelect, type Option } from './OptionSelect';

type SettingsPatch = Partial<Pick<Program, 'level' | 'language'>>;

type ProgramSettingsProps = {
  program: Program;
  onChange: (patch: SettingsPatch) => void;
};

const LEVELS: Option<LevelHint>[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];
const LANGUAGES: Option<ProgramLanguage>[] = [
  { value: 'en', label: 'English' },
  { value: 'ro', label: 'Romanian' },
];

const FIELD_CLASS = 'grid min-w-36 flex-1 gap-1 sm:flex sm:flex-none sm:items-center sm:gap-2';
const SELECT_CLASS = 'w-full min-w-0 sm:w-auto sm:min-w-36';
const FIXED_REASON = 'Fixed once a version is published';

type FixedSettingProps = { label: string; reasonLabel: string; value: string | undefined };

function FixedSetting({ label, reasonLabel, value }: FixedSettingProps) {
  return (
    <div className={FIELD_CLASS}>
      <span className="flex items-center gap-3">
        <span className="text-sm font-medium text-text-secondary">{label}</span>
        <IconHint label={reasonLabel} icon={<Info aria-hidden="true" size={14} />} size="compact" tone="muted">
          {FIXED_REASON}
        </IconHint>
      </span>
      <span className="flex min-h-10 items-center text-sm font-medium text-text-primary sm:min-w-36">{value}</span>
    </div>
  );
}

export function ProgramSettings({ program, onChange }: ProgramSettingsProps) {
  const ids = { level: useId(), language: useId() };
  const fixed = program.versions.some(other => other.state === 'published');

  return (
    <div role="group" aria-label="Program settings" className="flex w-full flex-wrap items-center gap-4 sm:w-auto">
      {fixed ? (
        <FixedSetting label="Level" reasonLabel="Why the level is fixed" value={LEVELS.find(option => option.value === program.level)?.label} />
      ) : (
        <div data-parity="settings-level-field" className={FIELD_CLASS}>
          <Label htmlFor={ids.level} className="text-text-secondary">
            Level
          </Label>
          <div data-parity="settings-level-control" className={SELECT_CLASS}>
            <OptionSelect id={ids.level} options={LEVELS} value={program.level} onChange={level => onChange({ level })} />
          </div>
        </div>
      )}
      {fixed ? (
        <FixedSetting label="Language" reasonLabel="Why the language is fixed" value={LANGUAGES.find(option => option.value === program.language)?.label} />
      ) : (
        <div data-parity="settings-language-field" className={FIELD_CLASS}>
          <Label htmlFor={ids.language} className="text-text-secondary">
            Language
          </Label>
          <div data-parity="settings-language-control" className={SELECT_CLASS}>
            <OptionSelect id={ids.language} options={LANGUAGES} value={program.language} onChange={language => onChange({ language })} />
          </div>
        </div>
      )}
    </div>
  );
}
