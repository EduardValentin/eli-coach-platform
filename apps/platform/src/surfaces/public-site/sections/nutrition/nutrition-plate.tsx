import {
  publicEase,
  useClientReducedMotionPreference,
} from "~/shared/design-system/motion";
import { motion } from "motion/react";
import { useState } from "react";

const RIM_RADIUS = 112;
const RIM_CIRCUMFERENCE = Math.round(2 * Math.PI * RIM_RADIUS);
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

function arcTransition(delayS: number): string {
  return `stroke-dasharray ${ARC_DRAW_S}s cubic-bezier(${publicEase.join(", ")}) ${delayS}s, opacity 0s linear ${delayS}s`;
}

type NutritionPlateProps = {
  className?: string;
};

export function NutritionPlate({ className }: NutritionPlateProps) {
  const prefersReducedMotion = useClientReducedMotionPreference();
  const [isRevealed, setIsRevealed] = useState(false);
  const areArcsDrawn = prefersReducedMotion || isRevealed;

  return (
    <motion.svg
      aria-hidden="true"
      className={className}
      data-parity="nutrition-plate"
      fill="none"
      onViewportEnter={() => setIsRevealed(true)}
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 400 300"
      viewport={{ margin: "-80px", once: true }}
    >
      <g className="stroke-text-primary" strokeOpacity={0.28} strokeWidth={1.5}>
        <path d="M28 78v38c0 9 5 14 12 15v93M40 78v40M52 78v38c0 9-5 14-12 15" />
        <path d="M366 224V78c-12 10-18 30-18 52 0 12 6 18 18 20" />
      </g>

      <circle
        cx={200}
        cy={150}
        className="fill-surface-base stroke-border-subtle"
        r={132}
        style={{ filter: "drop-shadow(var(--shadow-floating))" }}
      />
      <circle cx={200} cy={150} r={92} className="stroke-border-subtle" />

      <g
        className="stroke-brand-primary"
        strokeWidth={7}
        transform="rotate(-90 200 150)"
      >
        {RIM_ARCS.map((arc, index) => {
          const delayS = SECTION_FADE_S + index * ARC_STAGGER_S;

          return (
            <circle
              cx={200}
              cy={150}
              data-parity={`nutrition-plate-arc-${index + 1}`}
              key={arc.offset}
              r={RIM_RADIUS}
              strokeDashoffset={arc.offset}
              strokeOpacity={arc.opacity}
              style={{
                opacity: areArcsDrawn ? 1 : 0,
                strokeDasharray: arcDasharray(areArcsDrawn ? arc.length : 0),
                transition: prefersReducedMotion
                  ? "none"
                  : arcTransition(delayS),
              }}
            />
          );
        })}
      </g>

      <circle cx={170} cy={128} className="fill-brand-primary-surface" r={30} />
      <circle
        cx={236}
        cy={176}
        className="fill-brand-secondary-surface"
        r={34}
      />
      <g className="stroke-text-primary" strokeWidth={1.6}>
        <path
          d="M160 96c20-4 40 8 42 26 2 17-11 29-28 31-18 2-34-8-36-25-2-16 8-29 22-32z"
          className="fill-surface-base"
        />
        <circle cx={171} cy={125} r={11} />
        <path d="M218 204c8-22 22-40 42-54" />
        <path
          d="M228 184c-12-4-17-14-15-26 12 3 18 13 15 26zM240 168c-9-8-10-19-4-29 10 7 12 18 4 29zM234 177c12 2 22-3 27-13-12-3-22 2-27 13zM246 162c11-1 19-8 21-19-12 0-20 7-21 19z"
          className="fill-surface-base"
        />
        <ellipse
          cx={160}
          cy={186}
          rx={6}
          ry={4}
          transform="rotate(-20 160 186)"
        />
        <ellipse
          cx={176}
          cy={196}
          rx={6}
          ry={4}
          transform="rotate(25 176 196)"
        />
        <ellipse
          cx={158}
          cy={204}
          rx={6}
          ry={4}
          transform="rotate(10 158 204)"
        />
        <ellipse
          cx={176}
          cy={214}
          rx={6}
          ry={4}
          transform="rotate(-30 176 214)"
        />
        <ellipse
          cx={194}
          cy={206}
          rx={6}
          ry={4}
          transform="rotate(-5 194 206)"
        />
      </g>
    </motion.svg>
  );
}
