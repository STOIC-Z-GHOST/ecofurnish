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
  checkHero,
  checkTestimonials,
  type HeroInput,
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

export async function saveHero(input: HeroInput): Promise<Result> {
  const session = await requireAdmin();
  if (await getDemo()) return { success: false, error: DEMO_OFF };
  const by = session.user.email ?? session.user.id;

  const checked = checkHero(input);
  if (!checked.ok) return { success: false, error: checked.error };
  const { headline, paragraph, button, image, imageAlt } = checked.value;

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

  const checked = checkTestimonials(items);
  if (!checked.ok) return { success: false, error: checked.error };
  const clean = checked.value;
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
