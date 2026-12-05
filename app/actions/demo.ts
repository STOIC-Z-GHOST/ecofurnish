"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import type { ProductInput } from "@/app/admin/actions";
import { getAdminAccess } from "@/lib/require-admin";
import { getDemo, saveDemoState, startDemo, stopDemo, type DemoProduct } from "@/lib/demo/sandbox";
import { SETTING_DEFS, TEXT_DEFS } from "@/lib/site-settings";
import { isSitePageSlug } from "@/lib/site-page-defaults";
import {
  checkHero,
  checkTestimonials,
  isDataPhotoUrl,
  type HeroInput,
  type HomeTestimonial,
} from "@/lib/site-content-shared";

/**
 * Everything a visitor can do in DEMO MODE. These actions only ever touch the
 * visitor's own private copy (lib/demo/sandbox.ts), never a real store table,
 * and they refuse anyone who isn't a signed-in admin or guest.
 */

type Result = { success: true } | { success: false; error: string };

const MAX_PRODUCTS = 40;

async function requireDemoUser() {
  const access = await getAdminAccess();
  if (!access || (access.level !== "admin" && access.level !== "guest")) {
    throw new Error("Demo mode is only for signed-in guests and admins.");
  }
}

async function requireDemo() {
  await requireDemoUser();
  const demo = await getDemo();
  if (!demo) throw new Error("Turn demo mode on first.");
  return demo;
}

function done(): Result {
  revalidatePath("/", "layout");
  return { success: true };
}

function fail(error: unknown): Result {
  return { success: false, error: error instanceof Error ? error.message : "Something went wrong." };
}

export async function setDemoMode(on: boolean): Promise<Result> {
  try {
    await requireDemoUser();
    if (on) await startDemo();
    else await stopDemo();
    return done();
  } catch (e) {
    return fail(e);
  }
}

/** Throw the demo copy away and start again from the sample data. */
export async function resetDemoMode(): Promise<Result> {
  try {
    await requireDemoUser();
    await startDemo();
    return done();
  } catch (e) {
    return fail(e);
  }
}

function str(value: unknown, max: number, label: string, required = false) {
  const s = typeof value === "string" ? value.trim() : "";
  if (required && !s) throw new Error(`${label} is required.`);
  if (s.length > max) throw new Error(`${label} is too long.`);
  return s;
}

// Only addresses that can't run code: a path on this site, an https link, or
// a small JPEG, PNG or WebP photo the visitor picked and that their browser
// shrank (see lib/resize-image.ts). Photos picked this way live only inside
// their own private copy.
const PRODUCT_PHOTO_MAX_CHARS = 250_000;
function photo(value: unknown) {
  if (typeof value === "string" && value.trim().startsWith("data:")) {
    const d = value.trim();
    if (!isDataPhotoUrl(d, PRODUCT_PHOTO_MAX_CHARS)) {
      throw new Error("That photo can't be used. Try a smaller JPEG, PNG or WebP.");
    }
    return d;
  }
  const s = str(value, 500, "Photo address");
  if (s && !s.startsWith("/") && !s.startsWith("https://")) throw new Error("Photo address must start with / or https://");
  if (s.startsWith("//")) throw new Error("Photo address is not valid.");
  return s;
}

// A private copy can hold photos now, so it gets a ceiling. Without one a
// visitor could keep adding photos until the table row is enormous.
const MAX_STATE_CHARS = 3_000_000;
async function saveCapped(demo: { id: string; state: Parameters<typeof saveDemoState>[1] }) {
  if (JSON.stringify(demo.state).length > MAX_STATE_CHARS) {
    throw new Error("Your demo copy is full. Remove a photo or two and try again.");
  }
  await saveDemoState(demo.id, demo.state);
}

export async function demoSaveProduct(id: string | null, input: ProductInput): Promise<Result> {
  try {
    const demo = await requireDemo();
    const price = str(input.price, 12, "Price", true);
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(price)) throw new Error("Price must be a number like 4500 or 4500.00.");
    const kg = str(input.plasticWeightKg, 8, "Plastic weight") || "0";
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(kg)) throw new Error("Plastic weight must be a number.");
    const stock = Math.floor(Number(input.stock));
    if (!Number.isFinite(stock) || stock < 0 || stock > 100000) throw new Error("Stock must be 0 or more.");
    const discount = Math.floor(Number(input.discountPercent ?? 0));

    const clean: DemoProduct = {
      id: id ?? `demo-product-${randomBytes(4).toString("hex")}`,
      name: str(input.name, 120, "Name", true),
      description: str(input.description, 1500, "Description"),
      price,
      imageUrl: photo(input.imageUrl),
      images: (Array.isArray(input.images) ? input.images : []).slice(0, 7).map(photo).filter(Boolean),
      category: str(input.category, 60, "Category", true),
      rooms: (Array.isArray(input.rooms) ? input.rooms : []).slice(0, 12).map((r) => str(r, 40, "Room")).filter(Boolean),
      stock,
      plasticWeightKg: kg,
      featured: Boolean(input.featured),
      discountPercent: Number.isFinite(discount) ? Math.min(Math.max(discount, 0), 90) : 0,
      discountReason: str(input.discountReason, 120, "Discount reason"),
      dealEndsAt: null,
      restockAt: null,
      variants: [],
    };

    const products = demo.state.products;
    const index = id ? products.findIndex((p) => p.id === id) : -1;
    if (id && index === -1) throw new Error("That demo product no longer exists.");
    if (index >= 0) products[index] = clean;
    else {
      if (products.length >= MAX_PRODUCTS) throw new Error(`Demo mode holds up to ${MAX_PRODUCTS} products.`);
      products.push(clean);
    }
    await saveCapped(demo);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoDeleteProduct(id: string): Promise<Result> {
  try {
    const demo = await requireDemo();
    demo.state.products = demo.state.products.filter((p) => p.id !== id);
    await saveDemoState(demo.id, demo.state);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoSavePage(slug: string, page: { title: string; body: string }): Promise<Result> {
  try {
    const demo = await requireDemo();
    if (!isSitePageSlug(slug)) throw new Error("Unknown page.");
    demo.state.pages[slug] = {
      title: str(page.title, 120, "Title", true),
      body: str(page.body, 20000, "Text", true),
    };
    await saveDemoState(demo.id, demo.state);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoSaveHero(input: HeroInput): Promise<Result> {
  try {
    const demo = await requireDemo();
    const checked = checkHero(input, true);
    if (!checked.ok) throw new Error(checked.error);
    demo.state.home = { ...(demo.state.home ?? {}), hero: checked.value };
    await saveCapped(demo);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoResetHero(): Promise<Result> {
  try {
    const demo = await requireDemo();
    if (demo.state.home) delete demo.state.home.hero;
    await saveCapped(demo);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoSaveTestimonials(items: HomeTestimonial[], demoTag: boolean): Promise<Result> {
  try {
    const demo = await requireDemo();
    const checked = checkTestimonials(items);
    if (!checked.ok) throw new Error(checked.error);
    demo.state.home = { ...(demo.state.home ?? {}), testimonials: checked.value, testimonialsDemoTag: Boolean(demoTag) };
    await saveCapped(demo);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoResetTestimonials(): Promise<Result> {
  try {
    const demo = await requireDemo();
    if (demo.state.home) {
      delete demo.state.home.testimonials;
      delete demo.state.home.testimonialsDemoTag;
    }
    await saveCapped(demo);
    return done();
  } catch (e) {
    return fail(e);
  }
}

export async function demoSaveSettings(
  values: Record<string, boolean>,
  texts: Record<string, string>
): Promise<Result> {
  try {
    const demo = await requireDemo();
    for (const def of SETTING_DEFS) {
      if (typeof values?.[def.key] === "boolean") demo.state.settings[def.key] = values[def.key];
    }
    for (const def of TEXT_DEFS) {
      const raw = texts?.[def.key];
      if (typeof raw === "string") demo.state.settings[def.key] = raw.trim().slice(0, def.max);
    }
    await saveDemoState(demo.id, demo.state);
    return done();
  } catch (e) {
    return fail(e);
  }
}
