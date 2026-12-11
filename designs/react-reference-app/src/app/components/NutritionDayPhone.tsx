import { ArrowLeftRight, Croissant, Fish, Salad } from 'lucide-react';
import { PhoneFrame } from './PhoneFrame';

const TODAY = 17;

const DAYS = [
  { letter: 'M', date: 14 },
  { letter: 'T', date: 15 },
  { letter: 'W', date: 16 },
  { letter: 'T', date: 17 },
  { letter: 'F', date: 18 },
  { letter: 'S', date: 19 },
  { letter: 'S', date: 20 },
];

const MACROS = [
  { id: 'protein', name: 'Protein', target: '149 g', fill: 'bg-brand w-[86%]' },
  { id: 'carbs', name: 'Carbs', target: '170 g', fill: 'bg-brand/60 w-[78%]' },
  { id: 'fat', name: 'Fat', target: '47 g', fill: 'bg-brand/30 w-[90%]' },
];

const MEALS = [
  { id: 'breakfast', name: 'Breakfast', dish: 'Greek yogurt bowl', meta: '380 kcal · 10 min', Glyph: Croissant },
  { id: 'lunch', name: 'Lunch', dish: 'Warm quinoa bowl', meta: '520 kcal · 20 min', Glyph: Salad },
  { id: 'dinner', name: 'Dinner', dish: 'Lemon ginger salmon', meta: '560 kcal · 25 min', Glyph: Fish },
];

const EYEBROW = 'text-phone-caption uppercase tracking-section-eyebrow text-muted-foreground font-bold';
const CARD = 'bg-card border border-border rounded-card shadow-card';

export function NutritionDayPhone() {
  return (
    <div
      data-parity="nutrition-phone"
      aria-hidden="true"
      className="-mx-6 lg:-mx-24 mb-10 flex items-start justify-center h-[340px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)] lg:@min-[62rem]:col-span-5 lg:@min-[62rem]:mx-0 lg:@min-[62rem]:mt-12 lg:@min-[62rem]:mb-0 lg:@min-[62rem]:h-auto lg:@min-[62rem]:justify-start lg:@min-[62rem]:overflow-visible lg:@min-[62rem]:[mask-image:none]"
    >
      <PhoneFrame
        statusBarVariant="dark"
        className="aspect-[9/16] w-(--size-public-platform-phone-base) shrink-0 sm:w-(--size-public-platform-phone-sm)"
      >
        <div
          data-parity="nutrition-phone-screen"
          className="absolute inset-0 bg-gradient-to-b from-brand/10 via-background to-background pt-12 px-4 flex flex-col gap-2.5 overflow-hidden text-left"
        >
          <div>
            <p className={EYEBROW}>My nutrition</p>
            <p className="text-phone-title font-semibold text-foreground leading-snug mt-0.5">Thursday, April 17</p>
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {DAYS.map(({ letter, date }, index) => {
              const isToday = date === TODAY;
              return (
                <div
                  key={date}
                  data-parity={`nutrition-phone-day-${index + 1}`}
                  className={`flex flex-col items-center py-1 ${isToday ? 'bg-brand rounded-compact text-brand-foreground' : ''}`}
                >
                  <span className={`text-phone-caption font-bold ${isToday ? '' : 'text-muted-foreground'}`}>
                    {letter}
                  </span>
                  <span
                    className={`text-caption leading-3.5 tabular-nums ${isToday ? 'font-semibold' : 'font-medium text-foreground'}`}
                  >
                    {date}
                  </span>
                </div>
              );
            })}
          </div>

          <div data-parity="nutrition-phone-target" className={`${CARD} p-3`}>
            <p className={EYEBROW}>Daily target</p>
            <div className="flex items-baseline gap-1.5 mt-1 mb-2">
              <span className="text-phone-value leading-7 font-serif font-medium text-foreground tabular-nums">1,700</span>
              <span className="text-micro text-muted-foreground">kcal/day</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {MACROS.map(({ id, name, target, fill }) => (
                <div key={id} data-parity={`nutrition-phone-macro-${id}`}>
                  <div className="flex items-baseline justify-between text-phone-caption">
                    <span className="font-medium text-foreground">{name}</span>
                    <span className="text-muted-foreground tabular-nums">{target}</span>
                  </div>
                  <div
                    data-parity={`nutrition-phone-macro-track-${id}`}
                    className="mt-0.75 h-1 rounded-full bg-border"
                  >
                    <div
                      data-parity={`nutrition-phone-macro-fill-${id}`}
                      className={`h-full rounded-full ${fill}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {MEALS.map(({ id, name, dish, meta, Glyph }) => (
              <div key={id} data-parity={`nutrition-phone-meal-${id}`} className={`${CARD} py-2.5 px-3`}>
                <div className="flex items-center justify-between">
                  <p className={EYEBROW}>{name}</p>
                  <span
                    data-parity={`nutrition-phone-swap-${id}`}
                    className="inline-flex items-center gap-0.75 rounded-full border border-border py-px px-1.5 text-phone-caption leading-tight font-medium text-foreground"
                  >
                    <ArrowLeftRight size={8} aria-hidden="true" />
                    Swap
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <span
                    data-parity={`nutrition-phone-dish-icon-${id}`}
                    className="size-7 shrink-0 flex items-center justify-center rounded-field bg-brand/10 text-brand"
                  >
                    <Glyph size={14} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-caption font-medium text-foreground leading-3.5">{dish}</p>
                    <p className="text-phone-caption text-muted-foreground tabular-nums">{meta}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </PhoneFrame>
    </div>
  );
}
