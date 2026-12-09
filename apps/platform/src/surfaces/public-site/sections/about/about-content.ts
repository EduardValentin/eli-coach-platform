import { ELI_PORTRAIT_PATHS } from "~/shared/brand/eli-portrait-paths";

import eliCoachCutoutPath from "./media/eli-cutout-880.webp?url&no-inline";
import storyGymPosterPath from "./media/story-gym-poster.webp?url&no-inline";
import storyGymVideoPath from "./media/story-gym.h264.mp4?url&no-inline";
import storyTrainingDayFoodPosterPath from "./media/story-training-day-food-poster.webp?url&no-inline";
import storyTrainingDayFoodVideoPath from "./media/story-training-day-food.h264.mp4?url&no-inline";
import storyMobilityPosterPath from "./media/story-mobility-poster.webp?url&no-inline";
import storyMobilityVideoPath from "./media/story-mobility.h264.mp4?url&no-inline";

export const ABOUT_COPY = {
  bioParagraphs: [
    "I am a personal trainer and nutrition coach, working with women who want to build strength, improve their nutrition, and feel stronger and healthier.",
    "My approach is shaped by both my professional experience and my own personal journey with training, nutrition, and learning how to better understand my body.",
    "My goal is to give you the tools, structure, and support to build a healthier relationship with food, feel more connected to your body, and make progress in a way that feels realistic, flexible, and sustainable.",
    "I create training and nutrition plans around your goals, your menstrual cycle, your energy levels, and what your week actually looks like.",
  ],
  heading: "Meet Eli, your coach",
  normalClosing:
    "Ready to start? Book a free 30-minute call and let's see if we're a fit.",
  waitlistClosing: "Doors open soon. Get on the list so yours is held.",
} as const;

export const ABOUT_CHIPS = [
  "IFBB Certified Trainer",
  "Certified Nutritionist",
  "Women Focused",
] as const;

export const ABOUT_MEDIA = {
  eliCoachCutout: eliCoachCutoutPath,
  eliPortraitSmall: ELI_PORTRAIT_PATHS.small,
} as const;

export const INSTAGRAM_PROFILE_URL = "https://www.instagram.com/elilungu_";

const DEFAULT_STORY_DURATION_MS = 10_000;

export const ABOUT_STORIES = [
  {
    alt: "Story 1 of 3",
    durationMs: 15_067,
    posterPath: storyTrainingDayFoodPosterPath,
    videoPath: storyTrainingDayFoodVideoPath,
  },
  {
    alt: "Story 2 of 3",
    durationMs: DEFAULT_STORY_DURATION_MS,
    posterPath: storyMobilityPosterPath,
    videoPath: storyMobilityVideoPath,
  },
  {
    alt: "Story 3 of 3",
    durationMs: DEFAULT_STORY_DURATION_MS,
    posterPath: storyGymPosterPath,
    videoPath: storyGymVideoPath,
  },
] as const;
