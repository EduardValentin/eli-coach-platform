import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const ENABLED_ONLY_MODIFIER = 'not-aria-disabled';

const twMerge = extendTailwindMerge({
  experimentalParseClassName: ({ className, parseClassName }) => {
    const parsed = parseClassName(className);

    return {
      ...parsed,
      modifiers: parsed.modifiers.filter((modifier) => modifier !== ENABLED_ONLY_MODIFIER),
    };
  },
  extend: {
    theme: {
      text: [
        'micro',
        'caption',
        'label',
        'md',
        'display-sm',
        'display-md',
        'display-lg',
        'value-lg',
        'public-my-method-figure-heading',
        'public-cycle-phase',
        'public-workout-note',
        'phone-caption',
        'phone-title',
        'phone-value',
        'public-footer-cta-heading-sm',
        'public-footer-cta-heading-md',
        'document-title',
        'document-chapter',
        'document-section',
        'document-figure',
        'document-card',
        'document-body',
        'document-table',
        'document-note',
      ],
      radius: [
        'checkbox',
        'tile',
        'field',
        'compact',
        'control',
        'card',
        'panel',
        'phone-frame',
      ],
      shadow: [
        'soft',
        'card',
        'action',
        'action-hover',
        'raised',
        'floating',
        'public-footer-cta-sheet',
        'phone-frame',
        'public-platform-cloud',
        'public-platform-cloud-active',
        'drawer',
      ],
      tracking: ['label', 'section-eyebrow'],
      leading: ['display-snug', 'document-prose'],
      container: ['reading', 'content', 'portal', 'stage', 'measure', 'prose-measure', 'rail-wrap', 'set-line'],
      spacing: ['document-tight', 'document-paragraph', 'document-gap', 'document-section', 'document-row'],
    },
    classGroups: {
      z: [{ z: ['sheet-overlay', 'sheet', 'floating-over-sheet'] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
