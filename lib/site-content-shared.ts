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
