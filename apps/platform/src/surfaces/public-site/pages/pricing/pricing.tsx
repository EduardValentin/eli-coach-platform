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
import { WaitlistAvailabilityStatus } from "~/bounded-contexts/sales/waitlist/ui/public/availability-status";
import { WaitlistEmailForm } from "~/bounded-contexts/sales/waitlist/ui/public/email-form";
import {
  presentWaitlist,
  type WaitlistPresentation,
} from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

export async function loader({ context }: LoaderFunctionArgs) {
  const { waitlistController } = context.get(waitlistContext);
  const waitlist = presentWaitlist(await waitlistController.getWaitlist());
  const { reducedPricingPlaces } = waitlist;

  return {
    cards: context
      .get(subscriptionsContext)
      .checkoutsController.loadPricingCards({
        tier: reducedPricingPlaces ? "reduced" : "regular",
      }),
    pricing: reducedPricingPlaces
      ? ({ pricing: "waitlist", reducedPricingPlaces } as const)
      : ({ pricing: "regular" } as const),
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
  const { cards, pricing, waitlist } = useLoaderData<typeof loader>();

  return (
    <section
      className="mx-auto max-w-7xl px-6 pt-32 pb-24"
      data-parity-root="Pricing"
    >
      <header className="mx-auto mb-16 max-w-3xl text-center">
        <h1 className="mb-6 font-heading text-4xl font-medium tracking-tight text-text-primary md:text-5xl lg:text-6xl">
          Coaching Plans
        </h1>
        <p className="mb-8 text-lg leading-7 text-copy-muted">
          {waitlist.mode === "disabled"
            ? "Choose your plan."
            : waitlist.showsBundleOffer
              ? "Join the waitlist and lock in reduced pricing on every coaching plan."
              : "Join the waitlist to hear when coaching opens."}
        </p>
      </header>

      <BundleSelector cards={cards} mode="public" {...pricing} />

      <p className="mx-auto mb-14 max-w-2xl text-center text-sm leading-5 text-copy-muted">
        On the 3- and 6-month plans, you may cancel within the first 7 days if
        coaching is not the right fit. After that, the full plan commitment
        applies.
      </p>

      <section
        className={cn(
          cardVariants(),
          "mx-auto w-full max-w-4xl p-8 text-center md:p-12",
        )}
      >
        {waitlist.mode === "disabled" ? (
          <AssessmentCallCta />
        ) : (
          <WaitlistPricingCta botDetection={botDetection} waitlist={waitlist} />
        )}
      </section>
    </section>
  );
}

function WaitlistPricingCta(props: {
  botDetection: PublicOutletContext["botDetection"];
  waitlist: WaitlistPresentation;
}) {
  const { isClosed, isUnavailable, mode } = props.waitlist;
  const usesNeutralCopy = isUnavailable || isClosed;

  return (
    <>
      <h2 className="mb-4 font-heading text-2xl font-medium leading-8 text-text-primary">
        {usesNeutralCopy
          ? "Join the coaching waitlist"
          : "Interested in the waitlist price?"}
      </h2>
      <p className="mb-8 text-base leading-6 text-copy-muted">
        Leave your email and you'll be the first to know when spots open.
      </p>
      <WaitlistEmailForm
        botDetection={props.botDetection}
        mode={mode}
        variant="light"
      />
      <div className="mt-6">
        <WaitlistAvailabilityStatus
          status={props.waitlist.availabilityStatus}
          variant="light"
        />
      </div>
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
