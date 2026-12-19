import type { GuideTextKey } from "~/bounded-contexts/programs/training-programs/public/program-editing";

export const SAMPLE_GUIDE_TEXTS: Record<GuideTextKey, string> = {
  legend: `**How to read your session**
**Reps 8–10** — Pick a weight that lets you reach this range with good form.
**RIR 2** — Reps in reserve: stop each set when you could do about 2 more. RIR 0 means to failure, with good form.`,
  noWeight: `No weight listed? Pick one that lets you finish the set at the RIR shown.`,
  warmUp: `**Warm-up**
3–5 min of light cardio until you feel warm, then the warm-up on your session page.`,
  coolDown: `**Cool-down (optional, 5 min):** Easy walking and a few stretches for the muscles you trained. Hold each stretch 20–30 seconds and breathe slowly.`,
  progression: `**How to progress:** Each week has its own targets: follow the reps, RIR and weight for the week you're in. If a weight feels too easy or too heavy for the RIR shown, adjust it and write down what you used, so I can set your next weeks from it.`,
  lowEnergy: `Low-energy session (20–30 min): mobility, an easy walk or light exercises. It still counts.`,
  calibration: `**Week 1 — finding your weights.** This week is about getting to know the exercises and finding the right weight for each one. Stop every set when you feel you could do about 2-3 more reps. From week 2, we'll push a bit harder.`,
  steps: `**Daily steps**
Walking is one of the most underrated tools for health and fat loss. Spread your steps through the day: a short walk after meals counts.`,
};
