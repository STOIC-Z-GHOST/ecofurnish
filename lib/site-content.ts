// Server only: reads the homepage wording the owner edits in Admin, Homepage.
// It lives in the same site_settings table as the on/off switches (one row per
// piece of wording), so no new table is needed. Anything without a row shows
// the built-in wording, and if the table can't be read the built-in wording is
// used, so this can never take the homepage down.
import "server-only";
import { cache } from "react";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import {
  BUILT_IN,
  HERO_DEFAULTS,
  cleanTestimonials,
  isAllowedPhotoUrl,
  type HeroContent,
  type HomeTestimonial,
} from "@/lib/site-content-shared";

export const CONTENT_KEYS = {
  heroHeadline: "heroHeadline",
  heroParagraph: "heroParagraph",
  heroButton: "heroButton",
  heroImage: "heroImage",
  heroImageAlt: "heroImageAlt",
  testimonials: "testimonialsJson",
  testimonialsDemoTag: "testimonialsDemoTag",
} as const;

export interface HomeContent {
  hero: HeroContent;
  /** True when at least one hero field was changed from the built-in wording. */
  heroEdited: boolean;
  testimonials: HomeTestimonial[];
  /** True once the owner has saved their own list (even an empty one). */
  testimonialsEdited: boolean;
  /** Show the small "Sample data" tag next to the heading. On until the owner turns it off. */
  testimonialsDemoTag: boolean;
}

async function load(): Promise<HomeContent> {
  const map = new Map<string, string>();
  try {
    const rows = await db.select().from(siteSettings);
    for (const row of rows) map.set(row.key, row.value);
  } catch (error) {
    console.error("Couldn't read the homepage wording, using the built-in wording:", error);
  }

  const pick = (key: string, fallback: string) => map.get(key)?.trim() || fallback;
  const image = pick(CONTENT_KEYS.heroImage, HERO_DEFAULTS.image);

  const hero: HeroContent = {
    headline: pick(CONTENT_KEYS.heroHeadline, HERO_DEFAULTS.headline),
    paragraph: pick(CONTENT_KEYS.heroParagraph, HERO_DEFAULTS.paragraph),
    button: pick(CONTENT_KEYS.heroButton, HERO_DEFAULTS.button),
    image: isAllowedPhotoUrl(image) ? image : HERO_DEFAULTS.image,
    imageAlt: pick(CONTENT_KEYS.heroImageAlt, HERO_DEFAULTS.imageAlt),
  };
  // A custom photo with the default description would describe the wrong picture.
  if (hero.image !== HERO_DEFAULTS.image && !map.get(CONTENT_KEYS.heroImageAlt)?.trim()) {
    hero.imageAlt = "Homepage welcome photo";
  }
  const heroEdited =
    hero.headline !== HERO_DEFAULTS.headline ||
    hero.paragraph !== HERO_DEFAULTS.paragraph ||
    hero.button !== HERO_DEFAULTS.button ||
    hero.image !== HERO_DEFAULTS.image ||
    Boolean(map.get(CONTENT_KEYS.heroImageAlt)?.trim());

  let testimonials = BUILT_IN;
  let testimonialsEdited = false;
  const raw = map.get(CONTENT_KEYS.testimonials);
  if (raw !== undefined) {
    try {
      testimonials = cleanTestimonials(JSON.parse(raw));
      testimonialsEdited = true;
    } catch {
      testimonials = BUILT_IN;
    }
  }

  return {
    hero,
    heroEdited,
    testimonials,
    testimonialsEdited,
    testimonialsDemoTag: map.get(CONTENT_KEYS.testimonialsDemoTag) !== "false",
  };
}

/** The homepage wording, read once per request. */
export const getHomeContent = cache(load);
