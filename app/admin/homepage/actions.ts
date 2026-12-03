"use server";

import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { put } from "@vercel/blob";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import { requireAdmin } from "@/lib/require-admin";
import { getDemo } from "@/lib/demo/sandbox";
import { CONTENT_KEYS } from "@/lib/site-content";
import {
  HERO_LIMITS,
  LONG_DASH,
  LONG_DASH_MESSAGE,
  TESTIMONIAL_LIMITS,
  cleanTestimonials,
  isAllowedPhotoUrl,
  type HomeTestimonial,
} from "@/lib/site-content-shared";

type Result = { success: true } | { success: false; error: string };

const DEMO_OFF = "Saving is turned off in demo mode. Switch demo mode off on the home page to edit the real homepage.";
const SETUP_HINT =
  "Couldn't save. Has the site_settings table been created in the database? (Run batch-f-run-in-neon-first.sql.)";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // under Vercel's 4.5MB server-upload cap

async function saveRows(rows: { key: string; value: string }[], by: string) {
  for (const row of rows) {
    await db
      .insert(siteSettings)
      .values({ ...row, updatedBy: by })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: { value: row.value, updatedAt: new Date(), updatedBy: by },
      });
  }
}

/** Same storage as product photos (Vercel Blob), in its own "site/" folder. */
export async function uploadHeroImage(formData: FormData) {
  await requireAdmin();
  if (await getDemo()) return { success: false as const, error: DEMO_OFF };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { success: false as const, error: "No file selected." };
  }
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { success: false as const, error: "Please upload a JPEG, PNG, or WebP image." };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { success: false as const, error: "Image is too large, please keep it under 4MB." };
  }
  try {
    const blob = await put(`site/hero-${file.name}`, file, { access: "public", addRandomSuffix: true });
    return { success: true as const, url: blob.url };
  } catch (err) {
    console.error("Hero image upload failed:", err);
    return { success: false as const, error: "Upload failed, please try again." };
  }
}

export interface HeroInput {
  headline: string;
  paragraph: string;
  button: string;
  image: string;
  imageAlt: string;
}

export async function saveHero(input: HeroInput): Promise<Result> {
  const session = await requireAdmin();
  if (await getDemo()) return { success: false, error: DEMO_OFF };
  const by = session.user.email ?? session.user.id;

  const headline = String(input?.headline ?? "").trim();
  const paragraph = String(input?.paragraph ?? "").trim();
  const button = String(input?.button ?? "").trim();
  const image = String(input?.image ?? "").trim();
  const imageAlt = String(input?.imageAlt ?? "").trim();

  if (!headline) return { success: false, error: "The headline can't be empty." };
  if (!paragraph) return { success: false, error: "The paragraph can't be empty." };
  if (!button) return { success: false, error: "The button text can't be empty." };
  if (headline.length > HERO_LIMITS.headline) return { success: false, error: `The headline is longer than ${HERO_LIMITS.headline} characters.` };
  if (paragraph.length > HERO_LIMITS.paragraph) return { success: false, error: `The paragraph is longer than ${HERO_LIMITS.paragraph} characters.` };
  if (button.length > HERO_LIMITS.button) return { success: false, error: `The button text is longer than ${HERO_LIMITS.button} characters.` };
  if (imageAlt.length > HERO_LIMITS.imageAlt) return { success: false, error: `The photo description is longer than ${HERO_LIMITS.imageAlt} characters.` };
  if ([headline, paragraph, button, imageAlt].some((t) => LONG_DASH.test(t))) return { success: false, error: LONG_DASH_MESSAGE };
  if (!isAllowedPhotoUrl(image)) return { success: false, error: "That photo can't be used. Upload one with the button instead." };

  try {
    await saveRows(
      [
        { key: CONTENT_KEYS.heroHeadline, value: headline },
        { key: CONTENT_KEYS.heroParagraph, value: paragraph },
        { key: CONTENT_KEYS.heroButton, value: button },
        { key: CONTENT_KEYS.heroImage, value: image },
        { key: CONTENT_KEYS.heroImageAlt, value: imageAlt },
      ],
      by
    );
  } catch (error) {
    console.error("Couldn't save the hero:", error);
    return { success: false, error: SETUP_HINT };
  }
  revalidatePath("/");
  return { success: true };
}

/** Back to the built-in headline, paragraph, button and photo. */
export async function resetHero(): Promise<Result> {
  await requireAdmin();
  if (await getDemo()) return { success: false, error: DEMO_OFF };
  try {
    await db
      .delete(siteSettings)
      .where(
        inArray(siteSettings.key, [
          CONTENT_KEYS.heroHeadline,
          CONTENT_KEYS.heroParagraph,
          CONTENT_KEYS.heroButton,
          CONTENT_KEYS.heroImage,
          CONTENT_KEYS.heroImageAlt,
        ])
      );
  } catch (error) {
    console.error("Couldn't reset the hero:", error);
    return { success: false, error: SETUP_HINT };
  }
  revalidatePath("/");
  return { success: true };
}

export async function saveTestimonials(items: HomeTestimonial[], demoTag: boolean): Promise<Result> {
  const session = await requireAdmin();
  if (await getDemo()) return { success: false, error: DEMO_OFF };
  const by = session.user.email ?? session.user.id;

  if (!Array.isArray(items)) return { success: false, error: "Nothing to save." };
  if (items.length > TESTIMONIAL_LIMITS.max) return { success: false, error: `You can show up to ${TESTIMONIAL_LIMITS.max} reviews.` };

  // A half-filled card is an error the owner should see, not something to drop quietly.
  for (let i = 0; i < items.length; i++) {
    const t = items[i];
    const name = String(t?.name ?? "").trim();
    const role = String(t?.role ?? "").trim();
    const comment = String(t?.comment ?? "").trim();
    if (!name || !comment) return { success: false, error: `Review ${i + 1} needs a name and a comment, or remove it.` };
    if (name.length > TESTIMONIAL_LIMITS.name) return { success: false, error: `Review ${i + 1}: the name is longer than ${TESTIMONIAL_LIMITS.name} characters.` };
    if (role.length > TESTIMONIAL_LIMITS.role) return { success: false, error: `Review ${i + 1}: the line under the name is longer than ${TESTIMONIAL_LIMITS.role} characters.` };
    if (comment.length > TESTIMONIAL_LIMITS.comment) return { success: false, error: `Review ${i + 1}: the comment is longer than ${TESTIMONIAL_LIMITS.comment} characters.` };
    if ([name, role, comment].some((x) => LONG_DASH.test(x))) return { success: false, error: `Review ${i + 1}: ${LONG_DASH_MESSAGE}` };
  }

  const clean = cleanTestimonials(items);
  try {
    await saveRows(
      [
        { key: CONTENT_KEYS.testimonials, value: JSON.stringify(clean) },
        { key: CONTENT_KEYS.testimonialsDemoTag, value: demoTag ? "true" : "false" },
      ],
      by
    );
  } catch (error) {
    console.error("Couldn't save the testimonials:", error);
    return { success: false, error: SETUP_HINT };
  }
  revalidatePath("/");
  return { success: true };
}

/** Back to the built-in reviews and the "Sample data" tag. */
export async function resetTestimonials(): Promise<Result> {
  await requireAdmin();
  if (await getDemo()) return { success: false, error: DEMO_OFF };
  try {
    await db
      .delete(siteSettings)
      .where(inArray(siteSettings.key, [CONTENT_KEYS.testimonials, CONTENT_KEYS.testimonialsDemoTag]));
  } catch (error) {
    console.error("Couldn't reset the testimonials:", error);
    return { success: false, error: SETUP_HINT };
  }
  revalidatePath("/");
  return { success: true };
}
