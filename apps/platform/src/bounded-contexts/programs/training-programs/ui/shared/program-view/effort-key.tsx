import type { CardioIntensity } from "~/bounded-contexts/programs/training-programs/public/program-editing";

import { CARDIO_INTENSITY_WORDING, IntensityValue } from "./intensity-value";

/** What each of the day's intensities means, by the talk test. */
export function EffortKey({
  intensities,
}: {
  intensities: readonly CardioIntensity[];
}) {
  if (intensities.length === 0) return null;

  return (
    <dl className="grid gap-3" data-parity="effort-key">
      {intensities.map((intensity) => (
        <div className="flex items-center gap-3" key={intensity}>
          <dt>
            <IntensityValue intensity={intensity} />
          </dt>
          <dd className="text-base text-text-primary">
            {CARDIO_INTENSITY_WORDING[intensity].talkTest}
          </dd>
        </div>
      ))}
    </dl>
  );
}
