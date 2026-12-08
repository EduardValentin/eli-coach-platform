import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { motion, useReducedMotion, type TargetAndTransition, type Transition, type Variants } from 'motion/react';
import { Dumbbell, Moon, PersonStanding, type LucideIcon } from 'lucide-react';
import { cn } from './ui/utils';

type DayKind = { label: string; icon: LucideIcon; toneClassName: string };

const STRENGTH: DayKind = {
  label: 'Strength',
  icon: Dumbbell,
  toneClassName: '[--day-kind:var(--training-strength)] [--day-fill:var(--training-strength-soft)]',
};
const HYPERTROPHY: DayKind = { ...STRENGTH, label: 'Hypertrophy' };
const RECOVERY: DayKind = {
  label: 'Recovery',
  icon: PersonStanding,
  toneClassName: '[--day-kind:var(--training-recovery)] [--day-fill:var(--training-recovery-soft)]',
};
const REST: DayKind = {
  label: 'Rest',
  icon: Moon,
  toneClassName: '[--day-kind:var(--training-rest)] [--day-fill:var(--training-rest-soft)]',
};

type WorkoutDay = { id: string; name: string; kind: DayKind; session: string; note: string };

const days: WorkoutDay[] = [
  { id: 'mon', name: 'Mon', kind: STRENGTH, session: 'Lower body\u00A0· 50\u00A0min', note: '50 min lower body, with heavier weights and lower reps.' },
  { id: 'tue', name: 'Tue', kind: REST, session: '30\u00A0min walk', note: 'No training. Aim for 10,000 steps across the day and prioritize sleep.' },
  { id: 'wed', name: 'Wed', kind: RECOVERY, session: 'Mobility\u00A0· 20\u00A0min', note: '20 min of gentle mobility and stretching, at an easy pace.' },
  { id: 'thu', name: 'Thu', kind: STRENGTH, session: 'Upper body\u00A0· 50\u00A0min', note: '50 min upper body, with heavier weights and lower reps.' },
  { id: 'fri', name: 'Fri', kind: REST, session: '30\u00A0min walk', note: "No training. Take an easy walk and get a full night's sleep." },
  { id: 'sat', name: 'Sat', kind: HYPERTROPHY, session: 'Full body\u00A0· 50\u00A0min', note: '50 min full body, with moderate weights and higher reps.' },
  { id: 'sun', name: 'Sun', kind: RECOVERY, session: 'Mobility\u00A0· 20\u00A0min', note: '20 min of light mobility and stretching, at your own pace.' },
];

type DayCardTiming = {
  layout: Transition;
  card: Variants;
  noteInitial: TargetAndTransition | false;
  noteTransition: Transition;
  surfaceTransitionClassName: string;
  scrollBehavior: ScrollBehavior;
};

const INSTANT: Transition = { duration: 0 };

const FULL_MOTION: DayCardTiming = {
  layout: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  card: {
    hidden: { opacity: 0, y: 12 },
    show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.25, 0.1, 0.25, 1] } },
  },
  noteInitial: { opacity: 0 },
  noteTransition: { duration: 0.3, delay: 0.2, ease: 'easeOut' },
  surfaceTransitionClassName:
    '[transition:box-shadow_200ms_ease-out,background-color_300ms_ease-out,color_300ms_ease-out]',
  scrollBehavior: 'smooth',
};

const REDUCED_MOTION: DayCardTiming = {
  layout: INSTANT,
  card: { hidden: { opacity: 1, y: 0 }, show: { opacity: 1, y: 0 } },
  noteInitial: false,
  noteTransition: INSTANT,
  surfaceTransitionClassName: '',
  scrollBehavior: 'auto',
};

const ROW_VARIANTS: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };

type DayCardState = 'open' | 'closed';

function WorkoutDayCard({
  day,
  state,
  timing,
  onToggle,
}: {
  day: WorkoutDay;
  state: DayCardState;
  timing: DayCardTiming;
  onToggle: (dayId: string) => void;
}) {
  const isOpen = state === 'open';
  const Icon = day.kind.icon;
  const layoutTransition = { layout: timing.layout };

  return (
    <motion.li
      layout
      variants={timing.card}
      transition={layoutTransition}
      style={{ borderRadius: 16 }}
      className={cn(
        'relative flex shrink-0 flex-col forced-colors:border forced-colors:border-[CanvasText] min-w-min min-h-44 text-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-solid has-[:focus-visible]:outline-focus-ring',
        day.kind.toneClassName,
        timing.surfaceTransitionClassName,
        {
          'w-36 bg-[color:var(--day-fill)] shadow-[inset_0_0_0_1px_var(--day-kind),var(--shadow-card)] hover:shadow-[inset_0_0_0_2px_var(--day-kind),var(--shadow-action)] active:bg-[color:color-mix(in_srgb,var(--day-kind)_18%,var(--card))] active:shadow-[inset_0_0_0_2px_var(--day-kind),var(--shadow-card)] has-[:focus-visible]:shadow-[inset_0_0_0_2px_var(--day-kind),var(--shadow-card)] xl:w-auto xl:flex-1':
            !isOpen,
          'z-1 -my-8 w-[min(20rem,100vw-4.5rem)] bg-card shadow-[inset_0_0_0_1px_var(--day-kind),var(--shadow-raised)] xl:w-80 xl:flex-none':
            isOpen,
        },
      )}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => onToggle(day.id)}
        className={cn(
          "flex w-full flex-1 cursor-pointer flex-col items-stretch text-left font-normal [-webkit-tap-highlight-color:transparent] [--focus-ring:transparent] after:absolute after:inset-0 after:content-['']",
          { 'p-3': !isOpen, 'px-5 pt-5 pb-3': isOpen },
        )}
      >
        <span className="mb-auto flex items-start justify-between gap-2">
          <motion.span
            layout
            transition={layoutTransition}
            className={cn('inline-block font-serif font-medium', { 'text-xl': !isOpen, 'text-4xl': isOpen })}
          >
            {day.name}
          </motion.span>
          <motion.span
            layout
            transition={layoutTransition}
            aria-hidden="true"
            data-parity={`workout-day-icon-${day.id}`}
            className={cn('block shrink-0 text-[color:var(--day-kind)]', { 'mt-1 size-5': !isOpen, 'mt-0.5 size-9': isOpen })}
          >
            <Icon className="size-full" strokeWidth={isOpen ? 1.5 : 2} />
          </motion.span>
        </span>{' '}
        <motion.span
          layout="position"
          transition={layoutTransition}
          className={cn('mt-3 block font-semibold', {
            'text-sm': !isOpen,
            'text-base text-[color:var(--day-kind)]': isOpen,
          })}
        >
          {day.kind.label}
        </motion.span>{' '}
        <motion.span
          layout="position"
          transition={layoutTransition}
          className={cn('mt-0.5 block leading-snug', { 'min-h-[2lh] text-sm text-balance': !isOpen, 'text-base': isOpen })}
        >
          {day.session}
        </motion.span>
      </button>
      <div aria-live="polite" className="pointer-events-none relative">
        {isOpen && (
          <motion.p
            data-parity="workout-day-note"
            initial={timing.noteInitial}
            animate={{ opacity: 1 }}
            transition={timing.noteTransition}
            className="mx-5 mt-1 mb-5 border-t border-[color:color-mix(in_srgb,var(--day-kind)_30%,var(--card))] pt-3.5 font-serif text-public-workout-note font-normal lining-nums"
          >
            <span className="sr-only">
              {day.name}, {day.kind.label}.{' '}
            </span>
            {day.note}
          </motion.p>
        )}
      </div>
    </motion.li>
  );
}

export function WorkoutSchedule() {
  const headingId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLUListElement>(null);
  const timing = useReducedMotion() ? REDUCED_MOTION : FULL_MOTION;
  const [openDayId, setOpenDayId] = useState<string | null>(null);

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
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        isHorizontal = Math.abs(dx) > Math.abs(dy);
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

    wrapper.addEventListener('touchstart', onTouchStart, { passive: true });
    wrapper.addEventListener('touchmove', onTouchMove, { passive: false });
    wrapper.addEventListener('touchend', onTouchEnd, { passive: true });
    wrapper.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      wrapper.removeEventListener('touchstart', onTouchStart);
      wrapper.removeEventListener('touchmove', onTouchMove);
      wrapper.removeEventListener('touchend', onTouchEnd);
      wrapper.removeEventListener('touchcancel', onTouchEnd);
    };
  }, []);

  useEffect(() => {
    const row = scrollRef.current;
    const openCard = findOpenDayCard(row, openDayId);
    if (!row || !openCard || row.scrollWidth <= row.clientWidth) return;
    const left = openCard.offsetLeft - (row.clientWidth - openCard.offsetWidth) / 2;
    row.scrollTo({ left, behavior: timing.scrollBehavior });
  }, [openDayId, timing.scrollBehavior]);

  const toggleDay = (dayId: string) => setOpenDayId((current) => (current === dayId ? null : dayId));

  const closeOnEscape = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== 'Escape') return;
    const openCard = findOpenDayCard(scrollRef.current, openDayId);
    if (!openCard) return;
    openCard.querySelector('button')?.focus();
    setOpenDayId(null);
  };

  return (
    <section aria-labelledby={headingId} data-parity-root="WorkoutSchedule" className="pt-24 pb-20 bg-background">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-24" ref={wrapperRef}>
        <div className="text-center mb-4">
          <h2
            id={headingId}
            className="text-3xl md:text-4xl lg:text-5xl font-serif font-medium text-foreground mb-4 leading-tight"
          >
            Workouts that support your body
          </h2>
          <p className="text-base md:text-lg text-copy-muted leading-relaxed max-w-2xl mx-auto text-balance">
            Your program is tailored to your goal, your level, and the days you can train. You'll learn the
            fundamentals, move with better posture and more intention, and keep making progress, step by step.
          </p>
        </div>

        <motion.ul
          ref={scrollRef}
          aria-label="Weekly workout schedule"
          layoutScroll
          variants={ROW_VARIANTS}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: '-80px' }}
          onKeyDown={closeOnEscape}
          className="-mx-6 flex items-stretch gap-3 overflow-x-auto px-6 pt-12 pb-16 touch-pan-x touch-pan-y [scrollbar-width:none] [&::-webkit-scrollbar]:hidden xl:mx-auto xl:max-w-[70.5rem]"
        >
          {days.map((day) => (
            <WorkoutDayCard
              key={day.id}
              day={day}
              state={day.id === openDayId ? 'open' : 'closed'}
              timing={timing}
              onToggle={toggleDay}
            />
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

function findOpenDayCard(row: HTMLUListElement | null, openDayId: string | null) {
  const index = days.findIndex((day) => day.id === openDayId);
  if (!row || index < 0) return null;
  return row.children[index] as HTMLElement;
}
