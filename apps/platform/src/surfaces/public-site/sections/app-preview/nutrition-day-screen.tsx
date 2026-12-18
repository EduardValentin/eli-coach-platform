import { cn } from "~/shared/design-system/lib";
import { ArrowLeftRight, Clock, ShoppingCart, Utensils } from "lucide-react";

import { NUTRITION_DAY } from "./nutrition-day-content";

const EYEBROW_CLASS_NAME =
  "text-phone-caption uppercase tracking-section-eyebrow text-text-muted font-bold";
const CARD_CLASS_NAME = "rounded-card border bg-surface-base shadow-card";
const PILL_CLASS_NAME =
  "inline-flex items-center gap-0.75 rounded-full border bg-surface-base px-1.5 py-px text-phone-caption leading-tight font-medium whitespace-nowrap text-text-primary";

export function NutritionDayScreen() {
  const { title, days, selectedDate, targetKcal, macros, meals } =
    NUTRITION_DAY;

  return (
    <div
      className="absolute inset-0 flex flex-col gap-1.5 overflow-hidden bg-gradient-to-b from-brand-primary/10 via-surface-base to-surface-base px-3.5 pt-10 pb-3 text-left"
      data-testid="nutrition-day-screen"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-phone-title font-semibold text-text-primary">
          {title}
        </p>
        <span
          className={PILL_CLASS_NAME}
          data-testid="nutrition-day-shopping-list"
        >
          <ShoppingCart aria-hidden="true" size={9} />
          Shopping list
        </span>
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {days.map(({ letter, date }) => {
          const isSelected = date === selectedDate;

          return (
            <div
              aria-current={isSelected ? "date" : undefined}
              className={cn("flex flex-col items-center py-1", {
                "rounded-compact bg-brand-primary text-brand-primary-foreground":
                  isSelected,
              })}
              data-testid={`nutrition-day-cell-${date}`}
              key={date}
            >
              <span
                className={cn("text-phone-caption font-bold", {
                  "text-text-muted": !isSelected,
                })}
              >
                {letter}
              </span>
              <span
                className={cn("text-caption leading-3.5 tabular-nums", {
                  "font-semibold": isSelected,
                  "font-medium text-text-primary": !isSelected,
                })}
              >
                {date}
              </span>
            </div>
          );
        })}
      </div>

      <div
        className={cn(CARD_CLASS_NAME, "px-2.5 py-2.25")}
        data-testid="nutrition-day-target"
      >
        <p className={EYEBROW_CLASS_NAME}>Daily target</p>
        <div className="mt-1 flex items-baseline gap-1.5">
          <span className="font-heading text-phone-value leading-7 font-medium text-text-primary tabular-nums">
            {targetKcal.toLocaleString("en-US")}
          </span>
          <span className="text-micro text-text-muted">kcal/day</span>
        </div>
        <div className="mt-2 flex h-1.5 gap-0.5">
          {macros.map(({ id, percent, toneClassName }) => (
            <span
              className={cn("basis-0 rounded-full", toneClassName)}
              data-testid={`nutrition-day-split-${id}`}
              key={id}
              style={{ flexGrow: percent }}
            />
          ))}
        </div>
        <div className="mt-1.25 flex flex-wrap justify-between gap-x-2 text-phone-caption text-text-muted tabular-nums">
          {macros.map(({ id, name, percent, toneClassName }) => (
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap"
              data-testid={`nutrition-day-macro-${id}`}
              key={id}
            >
              <span className={cn("size-1.5 rounded-full", toneClassName)} />
              {name}{" "}
              <strong className="font-semibold text-text-primary">
                {percent}%
              </strong>
            </span>
          ))}
        </div>
      </div>

      {meals.map(({ id, name, dish, kcal, minutes }) => (
        <div
          className={cn(CARD_CLASS_NAME, "px-2.5 py-1.5")}
          data-testid={`nutrition-day-meal-${id}`}
          key={id}
        >
          <div className="flex items-center justify-between">
            <p className={EYEBROW_CLASS_NAME}>{name}</p>
            <span
              className={PILL_CLASS_NAME}
              data-testid={`nutrition-day-swap-${id}`}
            >
              <ArrowLeftRight aria-hidden="true" size={8} />
              Swap
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="flex size-6.5 shrink-0 items-center justify-center rounded-field bg-brand-primary-soft text-brand-primary">
              <Utensils aria-hidden="true" size={13} />
            </span>
            <div className="min-w-0">
              <p className="text-caption leading-3.5 font-medium text-text-primary">
                {dish}
              </p>
              <p className="flex items-center gap-1.5 text-phone-caption text-text-muted tabular-nums">
                <span>{kcal} kcal</span>
                <span className="inline-flex items-center gap-0.5">
                  <Clock aria-hidden="true" size={8} />
                  {minutes} min
                </span>
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
