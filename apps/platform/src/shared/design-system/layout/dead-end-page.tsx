import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { Link, type LinkProps } from "react-router";

import { cn } from "../lib/cn";
import type { DataAttributes } from "../lib/data-attributes";
import { buttonVariants, cardVariants, SectionEyebrow } from "../primitives";

const DEAD_END_BODY_CLASS_NAME =
  "flex flex-col items-center px-6 py-16 text-center";

type DeadEndIconTone = "neutral" | "secondary";

const ICON_TONE_CLASS_NAME: Record<DeadEndIconTone, string> = {
  neutral: "bg-surface-subtle text-text-muted",
  secondary: "bg-brand-secondary-surface text-brand-secondary",
};

type DeadEndContentProps = {
  children?: ReactNode;
  description: ReactNode;
  detail?: ReactNode;
  eyebrow?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  icon: ReactNode;
  iconParity?: string;
  iconTone?: DeadEndIconTone;
  title: string;
};

type DeadEndPageProps = DataAttributes &
  DeadEndContentProps & {
    landmarkLabel: string;
  };

function DeadEndContent(props: DeadEndContentProps) {
  const {
    children,
    description,
    detail,
    eyebrow,
    headingRef,
    icon,
    iconParity = "dead-end-icon",
    iconTone = "neutral",
    title,
  } = props;

  return (
    <>
      <div
        className={cn(
          "mb-6 flex size-20 items-center justify-center rounded-full",
          ICON_TONE_CLASS_NAME[iconTone],
        )}
        data-parity={iconParity}
      >
        {icon}
      </div>
      {eyebrow ? (
        <SectionEyebrow variant="muted">{eyebrow}</SectionEyebrow>
      ) : null}
      <h1
        className="font-heading text-display-md tracking-tight text-text-primary focus:outline-none"
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
      >
        {title}
      </h1>
      <p className="mt-4 max-w-md text-lg leading-relaxed text-text-secondary">
        {description}
      </p>
      {detail ? (
        <p
          className="mt-3 max-w-md text-base leading-relaxed text-text-secondary"
          data-parity="dead-end-detail"
        >
          {detail}
        </p>
      ) : null}
      {children ? (
        <div className="mt-8 flex justify-center">{children}</div>
      ) : null}
    </>
  );
}

export function DeadEndPage({
  children,
  description,
  detail,
  eyebrow,
  headingRef,
  icon,
  iconParity,
  iconTone,
  landmarkLabel,
  title,
  ...dataAttributes
}: DeadEndPageProps) {
  return (
    <main
      {...dataAttributes}
      aria-label={landmarkLabel}
      className={cn(
        DEAD_END_BODY_CLASS_NAME,
        "min-h-screen w-full justify-center bg-surface-page",
      )}
    >
      <DeadEndContent
        description={description}
        detail={detail}
        eyebrow={eyebrow}
        headingRef={headingRef}
        icon={icon}
        iconParity={iconParity}
        iconTone={iconTone}
        title={title}
      >
        {children}
      </DeadEndContent>
    </main>
  );
}

type DeadEndLinkProps = Omit<LinkProps, "className"> & {
  className?: string;
  direction: "back" | "forward";
};

export function DeadEndLink({
  children,
  className,
  direction,
  ...props
}: DeadEndLinkProps) {
  return (
    <Link
      className={cn(
        buttonVariants({ size: "lg", variant: "inverted" }),
        className,
      )}
      {...props}
    >
      {direction === "back" ? <ArrowLeft aria-hidden="true" size={18} /> : null}
      {children}
      {direction === "forward" ? (
        <ArrowRight aria-hidden="true" size={18} />
      ) : null}
    </Link>
  );
}

type DeadEndAnnouncement = "alert" | "none";

const ANNOUNCEMENT_ROLE: Record<DeadEndAnnouncement, "alert" | undefined> = {
  alert: "alert",
  none: undefined,
};

type DeadEndPanelProps = DataAttributes & {
  action?: ReactNode;
  announcement?: DeadEndAnnouncement;
  description: ReactNode;
  icon: ReactNode;
  title: string;
};

export function DeadEndPanel({
  action,
  announcement = "alert",
  description,
  icon,
  title,
  ...dataAttributes
}: DeadEndPanelProps) {
  return (
    <div
      {...dataAttributes}
      className={cn(
        cardVariants({ variant: "portal-panel" }),
        DEAD_END_BODY_CLASS_NAME,
      )}
      role={ANNOUNCEMENT_ROLE[announcement]}
    >
      <DeadEndContent description={description} icon={icon} title={title}>
        {action}
      </DeadEndContent>
    </div>
  );
}
