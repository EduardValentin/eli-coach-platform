import { ArrowRight } from "lucide-react";
import { cn } from "~/shared/design-system/lib";
import {
  buttonVariants,
  cardVariants,
} from "~/shared/design-system/primitives";
import {
  Link,
  useLoaderData,
  useOutletContext,
  type LoaderFunctionArgs,
  type MetaFunction,
  type ShouldRevalidateFunctionArgs,
} from "react-router";

import type { PublicOutletContext } from "~/surfaces/public-site/shell/layout";
import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";
import {
  subscriptionsContext,
  waitlistContext,
} from "~/bounded-contexts/sales/public/request-context";
import { BundleSelector } from "~/bounded-contexts/sales/subscriptions/ui/public/bundle-selector/bundle-selector";
import { WaitlistEmailForm } from "~/bounded-contexts/sales/waitlist/ui/public/email-form";
import {
  presentWaitlist,
  type WaitlistPresentation,
} from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

type WaitlistCtaCopy = { body: string; heading: string };

type PricingCopy = { headerLine: string; waitlistCta: WaitlistCtaCopy | null };

const NEUTRAL_WAITLIST_CTA: WaitlistCtaCopy = {
  body: "Leave your email and you'll be the first to know when spots open.",
  heading: "Join the coaching waitlist",
};

const NEUTRAL_PRICING_COPY: PricingCopy = {
  headerLine: "Join the waitlist to hear when coaching opens.",
  waitlistCta: NEUTRAL_WAITLIST_CTA,
};

const PRICING_COPY: Record<WaitlistPresentation["mode"], PricingCopy> = {
  closed: NEUTRAL_PRICING_COPY,
  disabled: { headerLine: "Choose your plan.", waitlistCta: null },
  open: {
    waitlistCta: {
      body: "Join the waitlist and confirm your email to hold a reduced-price spot.",
      heading: "Interested in the waitlist price?",
    },
    headerLine:
      "Join the waitlist and lock in reduced pricing on every coaching plan.",
  },
  unavailable: NEUTRAL_PRICING_COPY,
};

export async function loader({ context }: LoaderFunctionArgs) {
  const { waitlistController } = context.get(waitlistContext);
  const waitlist = presentWaitlist(await waitlistController.getWaitlist());

  return {
    cards: context
      .get(subscriptionsContext)
      .checkoutsController.loadPricingCards({
        tier: waitlist.showsBundleOffer ? "reduced" : "regular",
      }),
    waitlist,
  };
}

// A submission must not change what the page shows (PRD Rule 19), so the
// reading taken when the page loaded stays until the next page load.
export function shouldRevalidate({
  defaultShouldRevalidate,
  formMethod,
}: ShouldRevalidateFunctionArgs) {
  return formMethod ? false : defaultShouldRevalidate;
}

export const meta: MetaFunction = () => [
  { title: "Pricing | Evoa" },
  {
    name: "description",
    content:
      "1-on-1 coaching bundle pricing for women who want personalized training, nutrition support, and accountability.",
  },
];

export const handle = { publicContentFrame: "full-bleed" } as const;

export default function PricingRoute() {
  const { botDetection } = useOutletContext<PublicOutletContext>();
  const { cards, waitlist } = useLoaderData<typeof loader>();
  const { headerLine, waitlistCta } = PRICING_COPY[waitlist.mode];

  return (
    <section
      className="mx-auto max-w-7xl px-6 pt-32 pb-24"
      data-parity-root="Pricing"
    >
      <header className="mx-auto mb-16 max-w-3xl text-center">
        <h1 className="mb-6 font-heading text-4xl font-medium tracking-tight text-text-primary md:text-5xl lg:text-6xl">
          Coaching Plans
        </h1>
        <p className="mb-8 text-lg leading-7 text-copy-muted">{headerLine}</p>
      </header>

      <BundleSelector
        cards={cards}
        mode="public"
        pricing={waitlist.showsBundleOffer ? "waitlist" : "regular"}
      />

      <section
        className={cn(
          cardVariants(),
          "mx-auto w-full max-w-4xl p-8 text-center md:p-12",
        )}
      >
        {waitlistCta === null ? (
          <AssessmentCallCta />
        ) : (
          <WaitlistPricingCta
            botDetection={botDetection}
            copy={waitlistCta}
            mode={waitlist.mode}
          />
        )}
      </section>
    </section>
  );
}

function WaitlistPricingCta(props: {
  botDetection: PublicOutletContext["botDetection"];
  copy: WaitlistCtaCopy;
  mode: WaitlistPresentation["mode"];
}) {
  return (
    <>
      <h2 className="mb-4 font-heading text-2xl font-medium leading-8 text-text-primary">
        {props.copy.heading}
      </h2>
      <p className="mb-8 text-base leading-6 text-copy-muted">
        {props.copy.body}
      </p>
      <WaitlistEmailForm
        botDetection={props.botDetection}
        mode={props.mode}
        variant="light"
      />
    </>
  );
}

function AssessmentCallCta() {
  return (
    <>
      <h2 className="mb-4 font-heading text-2xl font-medium leading-8 text-text-primary">
        Ready to start?
      </h2>
      <p className="mb-8 text-base leading-6 text-copy-muted">
        We start with a free 30-minute call. We'll talk about your goals and
        your routine, and I'll explain how coaching works. Together, we'll see
        if it feels right. No pressure to decide.
      </p>
      <Link
        className={buttonVariants({ elevation: "raised", size: "lg" })}
        to={BOOK_PATH}
      >
        Book a Call
        <ArrowRight aria-hidden="true" size={18} />
      </Link>
    </>
  );
}
