import { isValidElement, type ReactElement, type ReactNode, type Ref } from 'react';
import { ArrowLeft, ArrowRight, type LucideIcon } from 'lucide-react';
import { Link, type LinkProps } from 'react-router';
import { SectionEyebrow } from './SectionEyebrow';
import { buttonVariants } from './ui/button';
import { cn } from './ui/utils';

// Shared by every dead end (404, 403, failed sign-in). Production replaces the
// whole route tree for these, so the page carries no navigation bar or footer
// and offers exactly one way out.
export const ERROR_PAGE_ACTION_CLASS = buttonVariants({ size: 'lg', variant: 'inverted' });

type DeadEndLinkProps = {
  to: LinkProps['to'];
  direction: 'back' | 'forward';
  className?: string;
  children: ReactNode;
};

export function DeadEndLink({ to, direction, className, children }: DeadEndLinkProps) {
  return (
    <Link to={to} className={cn(ERROR_PAGE_ACTION_CLASS, className)}>
      {direction === 'back' ? <ArrowLeft size={18} aria-hidden="true" /> : null}
      {children}
      {direction === 'forward' ? <ArrowRight size={18} aria-hidden="true" /> : null}
    </Link>
  );
}

export const FULL_PAGE_MESSAGE_SHELL_CLASS =
  'w-full min-h-screen bg-surface-page flex flex-col items-center justify-center px-6 py-16 text-center';

type DeadEndHeadingLevel = 'h1' | 'h2';

type DeadEndIcon = LucideIcon | ReactElement;

type DeadEndIconTone = 'neutral' | 'secondary';

const ICON_TONE_CLASS: Record<DeadEndIconTone, string> = {
  neutral: 'bg-surface-subtle text-muted-foreground',
  secondary: 'bg-brand-secondary-surface text-brand-secondary',
};

function isIconElement(icon: DeadEndIcon): icon is ReactElement {
  return isValidElement(icon);
}

function DeadEndIconGlyph({ icon }: { icon: DeadEndIcon }) {
  if (isIconElement(icon)) return icon;

  const Icon = icon;
  return <Icon size={36} aria-hidden="true" />;
}

export function DeadEndContent({
  icon,
  iconTone = 'neutral',
  iconParity = 'dead-end-icon',
  eyebrow,
  title,
  headingRef,
  headingLevel: Heading = 'h1',
  description,
  detail,
  children,
}: {
  icon: DeadEndIcon;
  iconTone?: DeadEndIconTone;
  iconParity?: string;
  eyebrow?: string;
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  headingLevel?: DeadEndHeadingLevel;
  description: ReactNode;
  detail?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <div
        className={cn(
          'w-20 h-20 rounded-full flex items-center justify-center mb-6',
          ICON_TONE_CLASS[iconTone],
        )}
        data-parity={iconParity}
      >
        <DeadEndIconGlyph icon={icon} />
      </div>
      {eyebrow ? <SectionEyebrow variant="muted">{eyebrow}</SectionEyebrow> : null}
      <Heading
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="font-serif text-display-md text-text-primary tracking-tight focus:outline-none"
      >
        {title}
      </Heading>
      <p className="mt-4 max-w-md text-lg text-text-secondary leading-relaxed">
        {description}
      </p>
      {detail ? (
        <p
          className="mt-3 max-w-md text-base text-text-secondary leading-relaxed"
          data-parity="dead-end-detail"
        >
          {detail}
        </p>
      ) : null}
      {children ? <div className="mt-8 flex justify-center">{children}</div> : null}
    </>
  );
}

type DeadEndAnnouncement = 'alert' | 'none';

const ANNOUNCEMENT_ROLE: Record<DeadEndAnnouncement, 'alert' | undefined> = {
  alert: 'alert',
  none: undefined,
};

export function DeadEndPanel({
  icon,
  title,
  headingLevel = 'h1',
  description,
  action,
  announcement = 'alert',
}: {
  icon: DeadEndIcon;
  title: string;
  headingLevel?: DeadEndHeadingLevel;
  description: ReactNode;
  action?: ReactNode;
  announcement?: DeadEndAnnouncement;
}) {
  return (
    <div
      role={ANNOUNCEMENT_ROLE[announcement]}
      className="bg-surface-base rounded-panel shadow-soft border border-border-default/50 flex flex-col items-center px-6 py-16 text-center"
    >
      <DeadEndContent icon={icon} title={title} headingLevel={headingLevel} description={description}>
        {action}
      </DeadEndContent>
    </div>
  );
}

export function ErrorPage({
  icon,
  iconTone,
  iconParity,
  eyebrow,
  title,
  headingRef,
  description,
  detail,
  children,
  landmarkLabel = 'Error',
  parityRoot,
}: {
  icon: DeadEndIcon;
  iconTone?: DeadEndIconTone;
  iconParity?: string;
  eyebrow?: string;
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  description: ReactNode;
  detail?: ReactNode;
  children?: ReactNode;
  landmarkLabel?: string;
  parityRoot?: string;
}) {
  return (
    <main
      aria-label={landmarkLabel}
      className={FULL_PAGE_MESSAGE_SHELL_CLASS}
      data-parity-root={parityRoot}
    >
      <DeadEndContent
        icon={icon}
        iconTone={iconTone}
        iconParity={iconParity}
        eyebrow={eyebrow}
        title={title}
        headingRef={headingRef}
        description={description}
        detail={detail}
      >
        {children}
      </DeadEndContent>
    </main>
  );
}
