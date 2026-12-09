import { cn } from "~/shared/design-system/lib";
import {
  publicEase,
  publicSectionRevealViewport,
  useClientReducedMotionPreference,
} from "~/shared/design-system/motion";
import { Dumbbell, Moon, PersonStanding, type LucideIcon } from "lucide-react";
import {
  motion,
  type TargetAndTransition,
  type Transition,
  type Variants,
} from "motion/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { resolveSwipeIntent } from "./swipe-intent";

type TrainingDayKind = {
  Icon: LucideIcon;
  label: string;
  toneClassName: string;
};

const STRENGTH = {
  Icon: Dumbbell,
  label: "Strength",
  toneClassName:
    "[--day-kind:var(--color-training-strength)] [--day-fill:var(--color-training-strength-soft)]",
} satisfies TrainingDayKind;

const HYPERTROPHY = {
  ...STRENGTH,
  label: "Hypertrophy",
} satisfies TrainingDayKind;

const RECOVERY = {
  Icon: PersonStanding,
  label: "Recovery",
  toneClassName:
    "[--day-kind:var(--color-training-recovery)] [--day-fill:var(--color-training-recovery-soft)]",
} satisfies TrainingDayKind;

const REST = {
  Icon: Moon,
  label: "Rest",
  toneClassName:
    "[--day-kind:var(--color-training-rest)] [--day-fill:var(--color-training-rest-soft)]",
} satisfies TrainingDayKind;

type WorkoutScheduleDay = {
  dayName: string;
  id: string;
  kind: TrainingDayKind;
  note: string;
  session: string;
};

const WORKOUT_SCHEDULE: readonly WorkoutScheduleDay[] = [
  {
    dayName: "Mon",
    id: "mon",
    kind: STRENGTH,
    note: "50 min lower body, with heavier weights and lower reps.",
    session: "Lower body\u00A0· 50\u00A0min",
  },
  {
    dayName: "Tue",
    id: "tue",
    kind: REST,
    note: "No training. Aim for 10,000 steps across the day and prioritize sleep.",
    session: "30\u00A0min walk",
  },
  {
    dayName: "Wed",
    id: "wed",
    kind: RECOVERY,
    note: "20 min of gentle mobility and stretching, at an easy pace.",
    session: "Mobility\u00A0· 20\u00A0min",
  },
  {
    dayName: "Thu",
    id: "thu",
    kind: STRENGTH,
    note: "50 min upper body, with heavier weights and lower reps.",
    session: "Upper body\u00A0· 50\u00A0min",
  },
  {
    dayName: "Fri",
    id: "fri",
    kind: REST,
    note: "No training. Take an easy walk and get a full night's sleep.",
    session: "30\u00A0min walk",
  },
  {
    dayName: "Sat",
    id: "sat",
    kind: HYPERTROPHY,
    note: "50 min full body, with moderate weights and higher reps.",
    session: "Full body\u00A0· 50\u00A0min",
  },
  {
    dayName: "Sun",
    id: "sun",
    kind: RECOVERY,
    note: "20 min of light mobility and stretching, at your own pace.",
    session: "Mobility\u00A0· 20\u00A0min",
  },
];

type DayCardTiming = {
  card: Variants;
  layout: Transition;
  noteInitial: TargetAndTransition | false;
  noteTransition: Transition;
  scrollBehavior: ScrollBehavior;
  surfaceTransitionClassName: string;
};

const INSTANT: Transition = { duration: 0 };

const LAYOUT_EASE = [0.22, 1, 0.36, 1] as const;
// Motion corrects the radius during the layout animation only when it is set inline.
const CARD_RADIUS = "var(--radius-card)";

const DAY_RING_CLASS_NAME =
  "[--day-ring:inset_0_0_0_var(--day-ring-width,1px)_var(--day-kind)]";

const CLOSED_CARD_CLASS_NAME = cn(
  "w-36 xl:w-auto xl:flex-1",
  "bg-[color:var(--day-fill)] active:bg-[color:color-mix(in_srgb,var(--day-kind)_18%,var(--color-surface-base))]",
  "hover:[--day-ring-width:2px] active:[--day-ring-width:2px] has-[:focus-visible]:[--day-ring-width:2px]",
  "shadow-[var(--day-ring),var(--shadow-card)] hover:shadow-[var(--day-ring),var(--shadow-action)] active:shadow-[var(--day-ring),var(--shadow-card)] has-[:focus-visible]:shadow-[var(--day-ring),var(--shadow-card)]",
);

const OPEN_CARD_CLASS_NAME = cn(
  "z-1 -my-8 w-[min(20rem,100vw-4.5rem)] xl:w-80 xl:flex-none",
  "bg-surface-base shadow-[var(--day-ring),var(--shadow-raised)]",
);

const FULL_MOTION: DayCardTiming = {
  card: {
    hidden: { opacity: 0, y: 12 },
    show: {
      opacity: 1,
      transition: { duration: 0.4, ease: publicEase },
      y: 0,
    },
  },
  layout: { duration: 0.5, ease: LAYOUT_EASE },
  noteInitial: { opacity: 0 },
  noteTransition: { delay: 0.2, duration: 0.3, ease: "easeOut" },
  scrollBehavior: "smooth",
  surfaceTransitionClassName:
    "[transition:box-shadow_200ms_ease-out,background-color_300ms_ease-out,color_300ms_ease-out]",
};

const REDUCED_MOTION: DayCardTiming = {
  card: { hidden: { opacity: 1, y: 0 }, show: { opacity: 1, y: 0 } },
  layout: INSTANT,
  noteInitial: false,
  noteTransition: INSTANT,
  scrollBehavior: "auto",
  // The global reduced-motion rule shortens every transition to 0.01ms; with no
  // property list that still paints the old width for one frame and skews centring.
  surfaceTransitionClassName: "transition-none **:transition-none",
};

const ROW_VARIANTS: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

type DayCardState = "open" | "closed";

type DayCardElements = { button: HTMLButtonElement; card: HTMLLIElement };

function WorkoutDayCard({
  day,
  forgetDayCard,
  onToggle,
  registerDayCard,
  state,
  timing,
}: {
  day: WorkoutScheduleDay;
  forgetDayCard: (dayId: string) => void;
  onToggle: (dayId: string) => void;
  registerDayCard: (dayId: string, elements: DayCardElements) => void;
  state: DayCardState;
  timing: DayCardTiming;
}) {
  const cardRef = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isOpen = state === "open";
  const Icon = day.kind.Icon;
  const layoutTransition = { layout: timing.layout };

  useEffect(() => {
    const { current: button } = buttonRef;
    const { current: card } = cardRef;

    if (!button || !card) return;

    registerDayCard(day.id, { button, card });

    return () => forgetDayCard(day.id);
  }, [day.id, forgetDayCard, registerDayCard]);

  return (
    <motion.li
      className={cn(
        "relative flex min-h-44 min-w-min shrink-0 flex-col forced-colors:border forced-colors:border-[CanvasText] text-text-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-focus-ring has-[:focus-visible]:outline-solid",
        DAY_RING_CLASS_NAME,
        day.kind.toneClassName,
        timing.surfaceTransitionClassName,
        {
          [CLOSED_CARD_CLASS_NAME]: !isOpen,
          [OPEN_CARD_CLASS_NAME]: isOpen,
        },
      )}
      layout
      ref={cardRef}
      style={{ borderRadius: CARD_RADIUS }}
      transition={layoutTransition}
      variants={timing.card}
    >
      <button
        aria-expanded={isOpen}
        className={cn(
          "flex w-full flex-1 cursor-pointer flex-col items-stretch text-left font-normal [-webkit-tap-highlight-color:transparent] [--color-focus-ring:transparent] after:absolute after:inset-0 after:content-['']",
          { "p-3": !isOpen, "px-5 pt-5 pb-3": isOpen },
        )}
        onClick={() => onToggle(day.id)}
        ref={buttonRef}
        type="button"
      >
        <span className="mb-auto flex items-start justify-between gap-2">
          <motion.span
            className={cn("inline-block font-heading font-medium", {
              "text-4xl": isOpen,
              "text-xl": !isOpen,
            })}
            layout
            transition={layoutTransition}
          >
            {day.dayName}
          </motion.span>
          <motion.span
            aria-hidden="true"
            className={cn("block shrink-0 text-[color:var(--day-kind)]", {
              "mt-0.5 size-9": isOpen,
              "mt-1 size-5": !isOpen,
            })}
            data-parity={`workout-day-icon-${day.id}`}
            layout
            transition={layoutTransition}
          >
            <Icon className="size-full" strokeWidth={isOpen ? 1.5 : 2} />
          </motion.span>
        </span>{" "}
        {/* The two {" "} nodes keep the day, the kind and the session line apart in the button's accessible name. */}
        <motion.span
          className={cn("mt-3 block font-semibold", {
            "text-base text-[color:var(--day-kind)]": isOpen,
            "text-sm": !isOpen,
          })}
          layout="position"
          transition={layoutTransition}
        >
          {day.kind.label}
        </motion.span>{" "}
        <motion.span
          className={cn("mt-0.5 block leading-snug", {
            "text-base": isOpen,
            "min-h-[2lh] text-sm text-balance": !isOpen,
          })}
          layout="position"
          transition={layoutTransition}
        >
          {day.session}
        </motion.span>
      </button>
      <div aria-live="polite" className="pointer-events-none relative">
        {isOpen && (
          <motion.p
            animate={{ opacity: 1 }}
            className="mx-5 mt-1 mb-5 border-t border-[color:color-mix(in_srgb,var(--day-kind)_30%,var(--color-surface-base))] pt-3.5 font-heading text-public-workout-note font-normal lining-nums"
            data-parity="workout-day-note"
            initial={timing.noteInitial}
            transition={timing.noteTransition}
          >
            <span className="sr-only">
              {day.dayName}, {day.kind.label}.{" "}
            </span>
            {day.note}
          </motion.p>
        )}
      </div>
    </motion.li>
  );
}

export function PublicWorkouts() {
  const scrollRef = useRef<HTMLUListElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const timing = useClientReducedMotionPreference()
    ? REDUCED_MOTION
    : FULL_MOTION;
  const [openDayId, setOpenDayId] = useState<string | null>(null);
  const dayCardElements = useRef(new Map<string, DayCardElements>());
  const registerDayCard = useCallback(
    (dayId: string, elements: DayCardElements) => {
      dayCardElements.current.set(dayId, elements);
    },
    [],
  );
  const forgetDayCard = useCallback((dayId: string) => {
    dayCardElements.current.delete(dayId);
  }, []);
  const dayCardElementsOf = (dayId: string | null) =>
    dayId === null ? undefined : dayCardElements.current.get(dayId);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const scroller = scrollRef.current;
    if (!wrapper || !scroller) return;

    let startX = 0;
    let startY = 0;
    let startScroll = 0;
    let isTracking = false;
    let isHorizontal: boolean | null = null;

    const onTouchStart = (event: TouchEvent) => {
      if (scroller.contains(event.target as Node)) return;
      const touch = event.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      startScroll = scroller.scrollLeft;
      isTracking = true;
      isHorizontal = null;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!isTracking) return;
      const touch = event.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (isHorizontal === null) {
        const intent = resolveSwipeIntent({ dx, dy }, 8);
        if (intent === "undecided") return;
        isHorizontal = intent === "horizontal";
      }
      if (isHorizontal) {
        scroller.scrollLeft = startScroll - dx;
        event.preventDefault();
      } else {
        isTracking = false;
      }
    };

    const onTouchEnd = () => {
      isTracking = false;
    };

    wrapper.addEventListener("touchstart", onTouchStart, { passive: true });
    wrapper.addEventListener("touchmove", onTouchMove, { passive: false });
    wrapper.addEventListener("touchend", onTouchEnd, { passive: true });
    wrapper.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      wrapper.removeEventListener("touchstart", onTouchStart);
      wrapper.removeEventListener("touchmove", onTouchMove);
      wrapper.removeEventListener("touchend", onTouchEnd);
      wrapper.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  useEffect(() => {
    const row = scrollRef.current;
    const openCard = dayCardElementsOf(openDayId)?.card;
    if (!row || !openCard || row.scrollWidth <= row.clientWidth) return;
    const left =
      openCard.offsetLeft - (row.clientWidth - openCard.offsetWidth) / 2;
    row.scrollTo({ behavior: timing.scrollBehavior, left });
  }, [openDayId, timing.scrollBehavior]);

  const toggleDay = (dayId: string) =>
    setOpenDayId((current) => (current === dayId ? null : dayId));

  const closeOnEscape = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== "Escape") return;
    const openElements = dayCardElementsOf(openDayId);
    if (!openElements) return;
    openElements.button.focus();
    setOpenDayId(null);
  };

  return (
    <section
      aria-label="Workouts that support your body"
      className="bg-surface-base pt-24 pb-20"
      data-parity-root="WorkoutSchedule"
    >
      <div
        className="mx-auto w-full max-w-stage px-6 lg:px-24"
        ref={wrapperRef}
      >
        <div className="mb-4 text-center">
          <h2 className="mb-4 font-heading text-3xl leading-tight font-medium text-text-primary md:text-4xl lg:text-5xl">
            Workouts that support your body
          </h2>
          <p className="mx-auto max-w-2xl text-base leading-relaxed text-balance text-copy-muted md:text-lg">
            You&apos;ll get a structured program, tailored to your goal, your
            level, and your schedule, where we prioritize fundamentals and good
            posture.
          </p>
        </div>

        <motion.ul
          aria-label="Weekly workout schedule"
          className="-mx-6 flex touch-pan-x touch-pan-y items-stretch gap-3 overflow-x-auto px-6 pt-12 pb-16 [scrollbar-width:none] xl:mx-auto xl:max-w-[70.5rem] [&::-webkit-scrollbar]:hidden"
          initial="hidden"
          layoutScroll
          onKeyDown={closeOnEscape}
          ref={scrollRef}
          variants={ROW_VARIANTS}
          viewport={publicSectionRevealViewport}
          whileInView="show"
        >
          {WORKOUT_SCHEDULE.map((day) => (
            <WorkoutDayCard
              day={day}
              forgetDayCard={forgetDayCard}
              registerDayCard={registerDayCard}
              key={day.id}
              onToggle={toggleDay}
              state={day.id === openDayId ? "open" : "closed"}
              timing={timing}
            />
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
