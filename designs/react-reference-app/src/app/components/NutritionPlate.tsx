import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

const PUBLIC_EASE = 'cubic-bezier(0.25, 0.1, 0.25, 1)';
const RIM_CIRCUMFERENCE = 704;
const SECTION_FADE_S = 0.6;
const ARC_DRAW_S = 0.4;
const ARC_STAGGER_S = 0.25;

const RIM_ARCS = [
  { length: 232, offset: 0, opacity: 1 },
  { length: 267, offset: -246, opacity: 0.6 },
  { length: 162, offset: -527, opacity: 0.3 },
];

function arcDasharray(length: number) {
  return `${length} ${RIM_CIRCUMFERENCE - length}`;
}

export function NutritionPlate({ className }: { className?: string }) {
  const shouldReduceMotion = useReducedMotion() === true;
  const [isRevealed, setIsRevealed] = useState(false);
  const areArcsDrawn = shouldReduceMotion || isRevealed;

  return (
    <motion.svg
      viewBox="0 0 400 300"
      aria-hidden="true"
      data-parity="nutrition-plate"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      viewport={{ once: true, margin: '-80px' }}
      onViewportEnter={() => setIsRevealed(true)}
    >
      <g stroke="var(--text-primary)" strokeOpacity={0.28} strokeWidth={1.5}>
        <path d="M28 78v38c0 9 5 14 12 15v93M40 78v40M52 78v38c0 9-5 14-12 15" />
        <path d="M366 224V78c-12 10-18 30-18 52 0 12 6 18 18 20" />
      </g>

      <circle
        cx={200}
        cy={150}
        r={132}
        fill="var(--surface-base)"
        stroke="var(--border-subtle)"
        style={{ filter: 'drop-shadow(var(--shadow-floating))' }}
      />
      <circle cx={200} cy={150} r={92} stroke="var(--border-subtle)" />

      <g stroke="var(--brand)" strokeWidth={7} transform="rotate(-90 200 150)">
        {RIM_ARCS.map((arc, index) => {
          const delayS = SECTION_FADE_S + index * ARC_STAGGER_S;

          return (
            <circle
              key={arc.offset}
              data-parity={`nutrition-plate-arc-${index + 1}`}
              cx={200}
              cy={150}
              r={112}
              strokeOpacity={arc.opacity}
              strokeDashoffset={arc.offset}
              style={{
                strokeDasharray: arcDasharray(areArcsDrawn ? arc.length : 0),
                opacity: areArcsDrawn ? 1 : 0,
                transition: shouldReduceMotion
                  ? 'none'
                  : `stroke-dasharray ${ARC_DRAW_S}s ${PUBLIC_EASE} ${delayS}s, opacity 0s linear ${delayS}s`,
              }}
            />
          );
        })}
      </g>

      <circle cx={170} cy={128} r={30} fill="var(--brand-surface)" />
      <circle cx={236} cy={176} r={34} fill="var(--brand-secondary-surface)" />
      <g stroke="var(--text-primary)" strokeWidth={1.6}>
        <path
          d="M160 96c20-4 40 8 42 26 2 17-11 29-28 31-18 2-34-8-36-25-2-16 8-29 22-32z"
          fill="var(--surface-base)"
        />
        <circle cx={171} cy={125} r={11} />
        <path d="M218 204c8-22 22-40 42-54" />
        <path
          d="M228 184c-12-4-17-14-15-26 12 3 18 13 15 26zM240 168c-9-8-10-19-4-29 10 7 12 18 4 29zM234 177c12 2 22-3 27-13-12-3-22 2-27 13zM246 162c11-1 19-8 21-19-12 0-20 7-21 19z"
          fill="var(--surface-base)"
        />
        <ellipse cx={160} cy={186} rx={6} ry={4} transform="rotate(-20 160 186)" />
        <ellipse cx={176} cy={196} rx={6} ry={4} transform="rotate(25 176 196)" />
        <ellipse cx={158} cy={204} rx={6} ry={4} transform="rotate(10 158 204)" />
        <ellipse cx={176} cy={214} rx={6} ry={4} transform="rotate(-30 176 214)" />
        <ellipse cx={194} cy={206} rx={6} ry={4} transform="rotate(-5 194 206)" />
      </g>
    </motion.svg>
  );
}
