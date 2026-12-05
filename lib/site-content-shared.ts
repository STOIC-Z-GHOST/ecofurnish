// Shared by the server (saving and reading) and the admin editor (limits and
// the live counters). Nothing in here reaches the database.
import { TESTIMONIALS as BUILT_IN_TESTIMONIALS } from "@/data/testimonials";

export const HERO_DEFAULTS = {
  headline: "Give waste a second life in your living room.",
  paragraph:
    "Furniture made from recycled plastic and reclaimed wood, designed for homes that feel good to come back to.",
  button: "Shop the collection",
  image: "/images/hero-living-room.jpg",
  imageAlt: "A warm, modern living room with cream sofas and a round coffee table",
} as const;

export const HERO_LIMITS = { headline: 90, paragraph: 220, button: 28, imageAlt: 140 } as const;

export const TESTIMONIAL_LIMITS = { max: 6, name: 40, role: 60, comment: 280 } as const;

export interface HomeTestimonial {
  id: string;
  name: string;
  role: string;
  comment: string;
}

export interface HeroContent {
  headline: string;
  paragraph: string;
  button: string;
  image: string;
  imageAlt: string;
}

export const BUILT_IN: HomeTestimonial[] = BUILT_IN_TESTIMONIALS.map((t) => ({ ...t }));

// Em and en dashes get pasted in from other tools and look out of place in
// the shop's wording, so the editor asks for a comma or a full stop instead.
export const LONG_DASH = /[\u2013\u2014]/;
export const LONG_DASH_MESSAGE = "Please avoid long dashes (\u2014 or \u2013). Use a comma, a full stop or a normal hyphen instead.";

/**
 * Only two kinds of photo address are allowed: a photo bundled with the site
 * (/images/...) or one uploaded to the shop's Vercel Blob storage. Anything
 * else would make the homepage photo fail to load, so it is refused here and
 * ignored when reading.
 */
export function isAllowedPhotoUrl(value: string): boolean {
  if (value.startsWith("/images/") && !value.includes("..") && !value.includes("//")) return true;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

/**
 * Guests and demo mode can't put files in the shop's storage, so a photo they
 * pick is shrunk in their browser and kept as a data address inside their own
 * private copy. Only small JPEG, PNG or WebP data addresses are accepted (never
 * SVG, which can carry script), and never for the real site.
 */
export const DEMO_PHOTO_MAX_CHARS = 450_000;
const DATA_PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export function isDataPhotoUrl(value: string, maxChars = DEMO_PHOTO_MAX_CHARS): boolean {
  return value.length <= maxChars && DATA_PHOTO.test(value);
}
export function isAllowedDemoPhotoUrl(value: string): boolean {
  return isAllowedPhotoUrl(value) || isDataPhotoUrl(value);
}

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export interface HeroInput {
  headline: string;
  paragraph: string;
  button: string;
  image: string;
  imageAlt: string;
}

/** The one set of rules for hero wording, used by the real save and the demo save. */
export function checkHero(input: HeroInput, allowDataPhoto = false): Checked<HeroInput> {
  const headline = String(input?.headline ?? "").trim();
  const paragraph = String(input?.paragraph ?? "").trim();
  const button = String(input?.button ?? "").trim();
  const image = String(input?.image ?? "").trim();
  const imageAlt = String(input?.imageAlt ?? "").trim();

  if (!headline) return { ok: false, error: "The headline can't be empty." };
  if (!paragraph) return { ok: false, error: "The paragraph can't be empty." };
  if (!button) return { ok: false, error: "The button text can't be empty." };
  if (headline.length > HERO_LIMITS.headline) return { ok: false, error: `The headline is longer than ${HERO_LIMITS.headline} characters.` };
  if (paragraph.length > HERO_LIMITS.paragraph) return { ok: false, error: `The paragraph is longer than ${HERO_LIMITS.paragraph} characters.` };
  if (button.length > HERO_LIMITS.button) return { ok: false, error: `The button text is longer than ${HERO_LIMITS.button} characters.` };
  if (imageAlt.length > HERO_LIMITS.imageAlt) return { ok: false, error: `The photo description is longer than ${HERO_LIMITS.imageAlt} characters.` };
  if ([headline, paragraph, button, imageAlt].some((t) => LONG_DASH.test(t))) return { ok: false, error: LONG_DASH_MESSAGE };
  const photoOk = allowDataPhoto ? isAllowedDemoPhotoUrl(image) : isAllowedPhotoUrl(image);
  if (!photoOk) return { ok: false, error: "That photo can't be used. Upload one with the button instead." };
  return { ok: true, value: { headline, paragraph, button, image, imageAlt } };
}

/** The one set of rules for the reviews list. A half-filled card is an error, not something to drop quietly. */
export function checkTestimonials(items: unknown): Checked<HomeTestimonial[]> {
  if (!Array.isArray(items)) return { ok: false, error: "Nothing to save." };
  if (items.length > TESTIMONIAL_LIMITS.max) return { ok: false, error: `You can show up to ${TESTIMONIAL_LIMITS.max} reviews.` };
  for (let i = 0; i < items.length; i++) {
    const t = (items[i] ?? {}) as Record<string, unknown>;
    const name = String(t.name ?? "").trim();
    const role = String(t.role ?? "").trim();
    const comment = String(t.comment ?? "").trim();
    if (!name || !comment) return { ok: false, error: `Review ${i + 1} needs a name and a comment, or remove it.` };
    if (name.length > TESTIMONIAL_LIMITS.name) return { ok: false, error: `Review ${i + 1}: the name is longer than ${TESTIMONIAL_LIMITS.name} characters.` };
    if (role.length > TESTIMONIAL_LIMITS.role) return { ok: false, error: `Review ${i + 1}: the line under the name is longer than ${TESTIMONIAL_LIMITS.role} characters.` };
    if (comment.length > TESTIMONIAL_LIMITS.comment) return { ok: false, error: `Review ${i + 1}: the comment is longer than ${TESTIMONIAL_LIMITS.comment} characters.` };
    if ([name, role, comment].some((x) => LONG_DASH.test(x))) return { ok: false, error: `Review ${i + 1}: ${LONG_DASH_MESSAGE}` };
  }
  return { ok: true, value: cleanTestimonials(items) };
}

/** Trim, drop empty entries, cap lengths and the number of reviews. */
export function cleanTestimonials(input: unknown): HomeTestimonial[] {
  if (!Array.isArray(input)) return [];
  const out: HomeTestimonial[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.trim().slice(0, TESTIMONIAL_LIMITS.name) : "";
    const role = typeof r.role === "string" ? r.role.trim().slice(0, TESTIMONIAL_LIMITS.role) : "";
    const comment = typeof r.comment === "string" ? r.comment.trim().slice(0, TESTIMONIAL_LIMITS.comment) : "";
    if (!name || !comment) continue;
    const id = typeof r.id === "string" && r.id ? r.id.slice(0, 40) : String(out.length + 1);
    out.push({ id, name, role, comment });
    if (out.length >= TESTIMONIAL_LIMITS.max) break;
  }
  return out;
}
