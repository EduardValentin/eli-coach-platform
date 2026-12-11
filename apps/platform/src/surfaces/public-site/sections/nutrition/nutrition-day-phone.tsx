import { PhoneFrame } from "~/shared/design-system/layout";
import { cn } from "~/shared/design-system/lib";
import { ArrowLeftRight, Croissant, Fish, Salad } from "lucide-react";

const TODAY = 17;

const DAYS = [
  { letter: "M", date: 14 },
  { letter: "T", date: 15 },
  { letter: "W", date: 16 },
  { letter: "T", date: 17 },
  { letter: "F", date: 18 },
  { letter: "S", date: 19 },
  { letter: "S", date: 20 },
];

const MACROS = [
  {
    id: "protein",
    name: "Protein",
    target: "149 g",
    fillClassName: "bg-brand-primary w-[86%]",
  },
  {
    id: "carbs",
    name: "Carbs",
    target: "170 g",
    fillClassName: "bg-brand-primary/60 w-[78%]",
  },
  {
    id: "fat",
    name: "Fat",
    target: "47 g",
    fillClassName: "bg-brand-primary/30 w-[90%]",
  },
];

const MEALS = [
  {
    id: "breakfast",
    name: "Breakfast",
    dish: "Greek yogurt bowl",
    caloriesAndPrepTime: "380 kcal · 10 min",
    DishIcon: Croissant,
  },
  {
    id: "lunch",
    name: "Lunch",
    dish: "Warm quinoa bowl",
    caloriesAndPrepTime: "520 kcal · 20 min",
    DishIcon: Salad,
  },
  {
    id: "dinner",
    name: "Dinner",
    dish: "Lemon ginger salmon",
    caloriesAndPrepTime: "560 kcal · 25 min",
    DishIcon: Fish,
  },
];

const EYEBROW_CLASS_NAME =
  "text-phone-caption uppercase tracking-section-eyebrow text-text-muted font-bold";
const CARD_CLASS_NAME = "border bg-surface-base rounded-card shadow-card";

export function NutritionDayPhone() {
  return (
    <div
      aria-hidden="true"
      className="-mx-6 mb-10 flex h-[340px] items-start justify-center overflow-hidden [mask-image:linear-gradient(to_bottom,black_calc(100%-24px),transparent)] lg:-mx-24 lg:@public-nutrition-columns:col-span-5 lg:@public-nutrition-columns:mx-0 lg:@public-nutrition-columns:mt-12 lg:@public-nutrition-columns:mb-0 lg:@public-nutrition-columns:h-auto lg:@public-nutrition-columns:justify-start lg:@public-nutrition-columns:overflow-visible lg:@public-nutrition-columns:[mask-image:none]"
      data-parity="nutrition-phone"
    >
      <PhoneFrame
        className="aspect-9/16 w-(--size-public-platform-phone-base) shrink-0 sm:w-(--size-public-platform-phone-sm)"
        statusBarVariant="dark"
      >
        <div
          className="absolute inset-0 flex flex-col gap-2.5 overflow-hidden bg-gradient-to-b from-brand-primary-soft via-surface-base to-surface-base px-4 pt-12 text-left"
          data-parity="nutrition-phone-screen"
        >
          <div>
            <p className={EYEBROW_CLASS_NAME}>My nutrition</p>
            <p className="mt-0.5 text-phone-title leading-snug font-semibold text-text-primary">
              Thursday, April 17
            </p>
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {DAYS.map(({ letter, date }, index) => {
              const isToday = date === TODAY;

              return (
                <div
                  className={cn("flex flex-col items-center py-1", {
                    "rounded-compact bg-brand-primary text-brand-primary-foreground":
                      isToday,
                  })}
                  data-parity={`nutrition-phone-day-${index + 1}`}
                  key={date}
                >
                  <span
                    className={cn("text-phone-caption font-bold", {
                      "text-text-muted": !isToday,
                    })}
                  >
                    {letter}
                  </span>
                  <span
                    className={cn("text-caption leading-3.5 tabular-nums", {
                      "font-semibold": isToday,
                      "font-medium text-text-primary": !isToday,
                    })}
                  >
                    {date}
                  </span>
                </div>
              );
            })}
          </div>

          <div
            className={cn(CARD_CLASS_NAME, "p-3")}
            data-parity="nutrition-phone-target"
          >
            <p className={EYEBROW_CLASS_NAME}>Daily target</p>
            <div className="mt-1 mb-2 flex items-baseline gap-1.5">
              <span className="font-heading text-phone-value leading-7 font-medium text-text-primary tabular-nums">
                1,700
              </span>
              <span className="text-micro text-text-muted">kcal/day</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {MACROS.map(({ id, name, target, fillClassName }) => (
                <div data-parity={`nutrition-phone-macro-${id}`} key={id}>
                  <div className="flex items-baseline justify-between text-phone-caption">
                    <span className="font-medium text-text-primary">
                      {name}
                    </span>
                    <span className="text-text-muted tabular-nums">
                      {target}
                    </span>
                  </div>
                  <div
                    className="mt-0.75 h-1 rounded-full bg-border-default"
                    data-parity={`nutrition-phone-macro-track-${id}`}
                  >
                    <div
                      className={cn("h-full rounded-full", fillClassName)}
                      data-parity={`nutrition-phone-macro-fill-${id}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {MEALS.map(({ id, name, dish, caloriesAndPrepTime, DishIcon }) => (
              <div
                className={cn(CARD_CLASS_NAME, "px-3 py-2.5")}
                data-parity={`nutrition-phone-meal-${id}`}
                key={id}
              >
                <div className="flex items-center justify-between">
                  <p className={EYEBROW_CLASS_NAME}>{name}</p>
                  <span
                    className="inline-flex items-center gap-0.75 rounded-full border px-1.5 py-px text-phone-caption leading-tight font-medium text-text-primary"
                    data-parity={`nutrition-phone-swap-${id}`}
                  >
                    <ArrowLeftRight aria-hidden="true" size={8} />
                    Swap
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-field bg-brand-primary-soft text-brand-primary"
                    data-parity={`nutrition-phone-dish-icon-${id}`}
                  >
                    <DishIcon aria-hidden="true" size={14} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-caption leading-3.5 font-medium text-text-primary">
                      {dish}
                    </p>
                    <p className="text-phone-caption text-text-muted tabular-nums">
                      {caloriesAndPrepTime}
                    </p>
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
