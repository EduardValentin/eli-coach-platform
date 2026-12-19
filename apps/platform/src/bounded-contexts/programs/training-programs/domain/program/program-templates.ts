import type { ProgramLanguage } from "./vocabulary";

export type TemplateKey =
  | "legend"
  | "noWeight"
  | "warmUp"
  | "coolDown"
  | "progression"
  | "lowEnergy"
  | "calibration"
  | "steps"
  | "missedDay"
  | "block.foundation"
  | "block.hypertrophy"
  | "block.strength"
  | "block.deload"
  | "split.full-body"
  | "split.upper-lower";

const TEMPLATES: Record<ProgramLanguage, Record<TemplateKey, string>> = {
  en: {
    "block.foundation": `**Building your base**
In these first weeks you learn the main movements well and get your body used to regular training.
**Your focus:** good form before heavier weights. Move slowly and with control.`,
    "block.hypertrophy": `**Building muscle**
In this block we build muscle.
**Your focus:** a little more each week. Write your weights and reps in your log, so I can see your progress.`,
    "block.strength": `**Getting stronger**
In this block you get stronger on your main lifts, with fewer reps and heavier weights.
**Your focus:** clean form under heavier load. If a rep starts to break down, stop the set.`,
    "block.deload": `**Recovery on purpose**
This week is lighter, so your body can recover and you come back stronger. It is part of the plan, not a step back.
**Your focus:** move well and rest.`,
    "split.full-body": `**Your split: Full Body, [2–3]x a week**
Every session trains your whole body: legs, glutes, back, chest and core.`,
    "split.upper-lower": `**Your split: Upper / Lower, 4x a week**
We alternate lower-body days (legs and glutes) with upper-body days (back, chest, shoulders and arms).`,
    legend: `**How to read your session**
**Reps 8–10** — Pick a weight that lets you reach this range with good form.
**RIR 2** — Reps in reserve: stop each set when you could do about 2 more. RIR 0 means to failure, with good form.`,
    noWeight: `No weight listed? Pick one that lets you finish the set at the RIR shown.`,
    warmUp: `**Warm-up**
3–5 min of light cardio, then the warm-up on your session page.`,
    coolDown: `**Cool-down (optional, 5 min):** Easy walking, then stretches for the muscles you trained. Hold each one 20–30 seconds.`,
    progression: `**How to progress:** Follow the reps, RIR and weight for the week you're in. If a weight is too easy or too heavy for the RIR, adjust it and write down what you used, so I can plan your next weeks.`,
    lowEnergy: `Low-energy session (20–30 min): mobility, an easy walk or light exercises. It still counts.`,
    calibration: `**Week 1 — finding your weights.** Stop every set when you could do about 2–3 more reps. From week 2, we push a bit harder.`,
    steps: `**Daily steps**
Spread your steps through the day. A short walk after a meal counts.`,
    missedDay: `**If you miss a session:** Carry on with the next one in the order. Don't double up.`,
  },
  ro: {
    "block.foundation": `**Construim baza**
În primele săptămâni înveți bine mișcările principale și îți obișnuiești corpul cu antrenamentul regulat.
**Focusul tău:** tehnică bună înaintea greutăților mai mari. Mișcă-te încet și controlat.`,
    "block.hypertrophy": `**Construim masă musculară**
În acest bloc construim masă musculară.
**Focusul tău:** puțin mai mult în fiecare săptămână. Notează greutățile și repetările în jurnal, ca să-ți văd progresul.`,
    "block.strength": `**Mai multă forță**
În acest bloc lucrăm la forță pe exercițiile principale, cu mai puține repetări și greutăți mai mari.
**Focusul tău:** tehnică curată sub greutăți mari. Dacă o repetare începe să se strice, oprește seria.`,
    "block.deload": `**Recuperare planificată**
Săptămâna asta e mai ușoară, ca să se refacă corpul și să revii cu forțe noi. Face parte din plan, nu e un pas înapoi.
**Focusul tău:** mișcă-te bine și odihnește-te.`,
    "split.full-body": `**Împărțirea ta: Full Body, [2–3]x pe săptămână**
Fiecare antrenament lucrează tot corpul: picioare, fesieri, spate, piept și abdomen.`,
    "split.upper-lower": `**Împărțirea ta: Upper / Lower, 4x pe săptămână**
Alternăm zilele Lower (picioare și fesieri) cu zilele Upper (spate, piept, umeri și brațe).`,
    legend: `**Cum îți citești antrenamentele**
**Repetări 8–10** — Alege o greutate cu care ajungi în acest interval cu tehnică bună.
**RIR 2** — Repetări în rezervă: oprește fiecare serie când ai mai putea face încă vreo 2. RIR 0 înseamnă până la cedare, cu tehnică bună.`,
    noWeight: `Fără greutate trecută? Alege una cu care termini seria la RIR-ul indicat.`,
    warmUp: `**Încălzire**
3–5 min de cardio ușor, apoi încălzirea din pagina antrenamentului.`,
    coolDown: `**Revenire (opțională, 5 min):** Mers ușor, apoi întinderi pentru mușchii lucrați. Ține fiecare întindere 20–30 de secunde.`,
    progression: `**Cum progresezi:** Urmează repetările, RIR-ul și greutatea din săptămâna în care ești. Dacă o greutate e prea ușoară sau prea grea pentru RIR, ajustează-o și notează ce ai folosit, ca să-ți pot planifica următoarele săptămâni.`,
    lowEnergy: `Zi cu energie scăzută (20–30 min): mobilitate, o plimbare ușoară sau exerciții ușoare. Contează și asta.`,
    calibration: `**Săptămâna 1 — găsește-ți greutatea.** Oprește fiecare serie când ai mai putea face vreo 2–3 repetări. Din săptămâna 2 tragem puțin mai tare.`,
    steps: `**Pași zilnici**
Împarte-ți pașii pe parcursul zilei. O plimbare scurtă după masă contează.`,
    missedDay: `**Dacă ratezi un antrenament:** Continuă cu următorul, în ordine. Nu face două într-o zi.`,
  },
};

const PLACEHOLDER_VALUE_KEYS: Record<string, string> = {
  "2–3": "days",
};

export function templateText(
  key: TemplateKey,
  language: ProgramLanguage,
): string {
  return TEMPLATES[language][key];
}

export function fillTemplate(
  text: string,
  values: Record<string, string | number>,
): string {
  return text.replace(/\[([^\]]+)\]/g, (placeholder, name: string) => {
    const valueKey = PLACEHOLDER_VALUE_KEYS[name] ?? name;
    const value = values[valueKey];

    return value === undefined ? placeholder : String(value);
  });
}
