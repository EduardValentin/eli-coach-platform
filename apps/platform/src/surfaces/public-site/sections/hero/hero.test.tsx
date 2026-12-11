// @vitest-environment happy-dom

import "@testing-library/jest-dom/vitest";

import { TURNSTILE_TEST_RESPONSE_TOKEN } from "~/shared/submission-checks/bot-detection-settings";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";

import type { BotDetectionConfig } from "~/shared/submission-checks/bot-detection";

import type { WaitlistReducedPricingPlaces } from "~/bounded-contexts/sales/waitlist/domain/waitlist";
import { presentWaitlist } from "~/bounded-contexts/sales/waitlist/ui/shared/waitlist-presentation";

import { PublicHero } from "./hero";

import { BOOK_PATH } from "~/bounded-contexts/scheduling/public/paths";

const STATIC_BOT_DETECTION = {
  provider: "static",
  token: TURNSTILE_TEST_RESPONSE_TOKEN,
} satisfies BotDetectionConfig;

const OPEN_PLACES = { remaining: 10, total: 10 };
const CLOSED_PLACES = { remaining: 0, total: 10 };

const activeOffer = {
  plan: "all-bundles",
  campaignSlug: "all-bundles-launch-1",
} as const;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function renderHero(
  waitlist: {
    enabled: boolean;
    reducedPricingPlaces: WaitlistReducedPricingPlaces | null;
  },
  options: {
    reducedMotion?: "always" | "never" | "user";
  } = {},
) {
  const waitlistPresentation = presentWaitlist({
    ...waitlist,
    offer: activeOffer,
  });
  const router = createMemoryRouter(
    [
      {
        element: (
          <PublicHero
            botDetection={STATIC_BOT_DETECTION}
            waitlist={waitlistPresentation}
          />
        ),
        path: "/",
      },
      {
        action: () =>
          new Response(null, { status: 404, statusText: "Not Found" }),
        path: "/api/waitlist",
      },
    ],
    { initialEntries: ["/"] },
  );

  const renderTree = (reducedMotion: "always" | "never" | "user") => (
    <MotionConfig reducedMotion={reducedMotion}>
      <RouterProvider router={router} />
    </MotionConfig>
  );
  const renderedHero = render(renderTree(options.reducedMotion ?? "never"));

  return {
    ...renderedHero,
    setReducedMotion(reducedMotion: "always" | "never" | "user") {
      renderedHero.rerender(renderTree(reducedMotion));
    },
  };
}

function getHeroSubmitButton() {
  const emailInput = screen.getByRole("textbox", { name: /\S/ });
  const form = emailInput.closest("form");

  if (!form) {
    throw new Error("Expected the hero email input to belong to a form.");
  }

  return within(form).getByRole("button", { name: /\S/ });
}

function heroVideo(container: HTMLElement) {
  const video = container.querySelector("video");

  if (!video) {
    throw new Error("Expected the hero to render a background video.");
  }

  return video;
}

function heroPosterPicture(container: HTMLElement) {
  const picture = container.querySelector("picture");

  if (!picture) {
    throw new Error("Expected the hero to render a poster picture.");
  }

  return picture;
}

function heroPosterImage(container: HTMLElement) {
  const image = heroPosterPicture(container).querySelector("img");

  if (!image) {
    throw new Error("Expected the hero poster picture to hold an image.");
  }

  return image;
}

function expectedHeroFileUrl(name: string, extension: string) {
  return expect.stringMatching(
    new RegExp(`/${name.replaceAll(".", "\\.")}[^/]*\\.${extension}`),
  );
}

describe("PublicHero local interactions", () => {
  it("renders an enabled waitlist state when the places are known", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: true };

    // act
    renderHero(waitlist);

    // assert
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /\S/ })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(getHeroSubmitButton()).toBeDisabled();
  });

  it.each([10, 8, 1])(
    "reads the reduced-pricing subtitle with no number when %i spots remain",
    (remaining) => {
      // arrange
      const waitlist = {
        enabled: true,
        reducedPricingPlaces: { remaining, total: 10 },
      };

      // act
      renderHero(waitlist);

      // assert
      const link = screen.getByRole("link", { name: "reduced pricing" });
      const subtitle = link.closest("p") as HTMLElement;

      expect(subtitle.textContent).toBe(
        "Strength and nutrition coaching for a better lifestyle. Join the waiting list for limited reduced pricing.",
      );
      expect(link).toHaveAttribute("href", "/pricing");
      expect(within(subtitle).getAllByRole("link")).toHaveLength(1);
    },
  );

  it("shows the plural spots left as a live counter", () => {
    // arrange
    const waitlist = {
      enabled: true,
      reducedPricingPlaces: { remaining: 8, total: 10 },
    };

    // act
    renderHero(waitlist);

    // assert
    expect(screen.getByRole("status")).toHaveTextContent("8 spots left");
  });

  it("shows the singular spot left when one spot remains", () => {
    // arrange
    const waitlist = {
      enabled: true,
      reducedPricingPlaces: { remaining: 1, total: 10 },
    };

    // act
    renderHero(waitlist);

    // assert
    expect(screen.getByRole("status")).toHaveTextContent("1 spot left");
  });

  it("shows no counter and the round-full eyebrow when no spot is left", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: CLOSED_PLACES, enabled: true };

    // act
    renderHero(waitlist);

    // assert
    expect(screen.getByText("This round is full")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/spots? left/)).not.toBeInTheDocument();
  });

  it("keeps the closed subtitle and shows the outage message when the places are unknown", () => {
    // arrange
    const closed = { reducedPricingPlaces: CLOSED_PLACES, enabled: true };
    const unknown = { reducedPricingPlaces: null, enabled: true };

    // act
    const { unmount } = renderHero(closed);

    // assert
    expect(
      screen.getByText(
        "Leave your email — I'll let you know when new spots open.",
      ),
    ).toBeInTheDocument();
    unmount();

    // act
    renderHero(unknown);

    // assert
    expect(
      screen.getByText("Join the waitlist to hear when coaching opens."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn't load waitlist availability right now.",
    );
  });

  it("keeps the waitlist form available with an error when observation is unavailable", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: null, enabled: true };

    // act
    renderHero(waitlist);

    // assert
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /\S/ })).toBeInTheDocument();
    expect(getHeroSubmitButton()).toBeDisabled();
  });

  it("renders the normal CTA as a booking link when waitlist mode is disabled", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };

    // act
    renderHero(waitlist);

    // assert
    expect(
      screen.getAllByRole("heading", { level: 1, name: /\S/ }),
    ).toHaveLength(1);
    expect(screen.getByRole("link", { name: /\S/ })).toHaveAttribute(
      "href",
      BOOK_PATH,
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("renders exactly one h1", () => {
    // arrange
    const waitlistEnabled = {
      reducedPricingPlaces: OPEN_PLACES,
      enabled: true,
    };
    const waitlistDisabled = {
      reducedPricingPlaces: OPEN_PLACES,
      enabled: false,
    };

    // act
    const { unmount } = renderHero(waitlistEnabled);
    const waitlistHeadingCount = screen.getAllByRole("heading", {
      level: 1,
      name: /\S/,
    }).length;
    unmount();
    renderHero(waitlistDisabled);
    const normalHeadingCount = screen.getAllByRole("heading", {
      level: 1,
      name: /\S/,
    }).length;

    // assert
    expect(waitlistHeadingCount).toBe(1);
    expect(normalHeadingCount).toBe(1);
  });

  it("renders a first-party hero video that waits before loading sources", async () => {
    // arrange
    vi.useFakeTimers();
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };

    // act
    const { container } = renderHero(waitlist);

    const video = heroVideo(container);
    const sourceCountBeforeLoading = video.querySelectorAll("source").length;
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    // assert
    expect(video).toHaveAttribute("preload", "none");
    expect(sourceCountBeforeLoading).toBe(0);
    const mediaSources = Array.from(container.querySelectorAll("[src]")).map(
      (element) => element.getAttribute("src"),
    );

    expect(
      mediaSources.every(
        (source) =>
          source !== null &&
          !source.includes("pexels.com") &&
          !source.includes("images.unsplash.com"),
      ),
    ).toBe(true);
  });

  it("paints a decorative poster behind the video, the portrait one on upright screens", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };

    // act
    const { container } = renderHero(waitlist);

    // assert
    const video = heroVideo(container);
    const posterPicture = heroPosterPicture(container);
    const posterImage = heroPosterImage(container);

    expect(video).not.toHaveAttribute("poster");
    expect(posterPicture.nextElementSibling).toBe(video);
    expect(posterPicture.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(
      Array.from(posterPicture.querySelectorAll("source")).map((source) => ({
        media: source.getAttribute("media"),
        srcSet: source.getAttribute("srcset"),
      })),
    ).toEqual([
      {
        media: "(orientation: portrait)",
        srcSet: expectedHeroFileUrl("hero-studio-poster-portrait", "webp"),
      },
    ]);
    expect(posterImage).toHaveAttribute("alt", "");
    expect(posterImage).toHaveAttribute(
      "src",
      expectedHeroFileUrl("hero-studio-poster-landscape", "webp"),
    );
  });

  it("loads the poster eagerly at high priority", () => {
    // arrange
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };

    // act
    const { container } = renderHero(waitlist);

    // assert
    const posterImage = heroPosterImage(container);

    expect(posterImage).toHaveAttribute("fetchpriority", "high");
    expect(posterImage).not.toHaveAttribute("loading", "lazy");
  });

  it("offers upright screens the portrait cut and every other screen the landscape cut, AV1 before H.264", async () => {
    // arrange
    vi.useFakeTimers();
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };
    const { container } = renderHero(waitlist);

    // act
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    // assert
    expect(
      Array.from(container.querySelectorAll("video source")).map((source) => ({
        media: source.getAttribute("media"),
        src: source.getAttribute("src"),
        type: source.getAttribute("type"),
      })),
    ).toEqual([
      {
        media: "(orientation: portrait)",
        src: expectedHeroFileUrl("hero-studio-loop-portrait.av1", "mp4"),
        type: 'video/mp4; codecs="av01.0.05M.08"',
      },
      {
        media: "(orientation: portrait)",
        src: expectedHeroFileUrl("hero-studio-loop-portrait.h264", "mp4"),
        type: "video/mp4",
      },
      {
        media: null,
        src: expectedHeroFileUrl("hero-studio-loop-landscape.av1", "mp4"),
        type: 'video/mp4; codecs="av01.0.08M.08"',
      },
      {
        media: null,
        src: expectedHeroFileUrl("hero-studio-loop-landscape.h264", "mp4"),
        type: "video/mp4",
      },
    ]);
  });

  it("keeps the poster only when reduced motion is requested", async () => {
    // arrange
    vi.useFakeTimers();
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };
    const options = { reducedMotion: "always" } as const;

    // act
    const { container } = renderHero(waitlist, options);

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    // assert
    expect(container.querySelector("video source")).not.toBeInTheDocument();
    expect(heroPosterImage(container)).toBeInTheDocument();
  });

  it("offers to play, not pause, the poster it keeps for a visitor saving data", async () => {
    // arrange
    vi.useFakeTimers();
    vi.stubGlobal("navigator", {
      ...navigator,
      connection: { saveData: true },
    });
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: false };

    // act
    const { container } = renderHero(waitlist);
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });

    // assert
    expect(container.querySelector("video source")).not.toBeInTheDocument();
    expect(heroPosterImage(container)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Play hero video" }),
    ).toBeInTheDocument();
  });

  it("operates video playback from focused keyboard controls", async () => {
    // arrange
    vi.useFakeTimers();
    const { container } = renderHero({
      reducedPricingPlaces: { remaining: 10, total: 10 },
      enabled: false,
    });
    const video = heroVideo(container);

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    vi.useRealTimers();

    const user = userEvent.setup();
    const videoControls = screen.getAllByRole("button", { name: /\S/ });
    const [playbackControl, restartControl] = videoControls;
    video.currentTime = 18;
    const bookingLink = screen.getByRole("link", { name: /\S/ });

    // act
    await user.tab();
    const bookingLinkReceivedFocus = bookingLink === document.activeElement;
    await user.tab();
    const playbackControlReceivedFocus =
      playbackControl === document.activeElement;
    await user.keyboard("{Enter}");
    const pausedAfterFirstActivation = video.paused;
    await user.keyboard(" ");
    const playingAfterSecondActivation = !video.paused;
    await user.tab();
    const restartControlReceivedFocus =
      restartControl === document.activeElement;
    await user.keyboard("{Enter}");

    // assert
    expect(videoControls).toHaveLength(2);
    expect(playbackControl).toHaveAccessibleName(/\S/);
    expect(restartControl).toHaveAccessibleName(/\S/);
    expect(bookingLinkReceivedFocus).toBe(true);
    expect(playbackControlReceivedFocus).toBe(true);
    expect(restartControlReceivedFocus).toBe(true);
    expect(pausedAfterFirstActivation).toBe(true);
    expect(playingAfterSecondActivation).toBe(true);
    expect(video.currentTime).toBe(0);
    expect(video.paused).toBe(false);
  });

  it("pauses active playback when reduced motion is requested", async () => {
    // arrange
    vi.useFakeTimers();
    const waitlist = { reducedPricingPlaces: OPEN_PLACES, enabled: true };
    const options = { reducedMotion: "never" } as const;

    // act
    const { container, setReducedMotion } = renderHero(waitlist, options);
    const video = heroVideo(container);

    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    vi.useRealTimers();
    const playingBeforePreferenceChange = !video.paused;
    setReducedMotion("always");

    // assert
    await waitFor(() => {
      expect(video.paused).toBe(true);
    });
    expect(playingBeforePreferenceChange).toBe(true);
  });
});
