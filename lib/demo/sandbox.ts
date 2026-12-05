import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { eq, lt } from "drizzle-orm";
import { db } from "@/db";
import { demoSandboxes } from "@/db/schema";
import { DEMO_PRODUCTS } from "@/lib/demo-data";
import type { Product } from "@/types/product";

/**
 * DEMO MODE. A signed-in guest (or admin) can switch the whole site over to
 * a private copy made of sample data. The copy lives in one row of the
 * demo_sandboxes table, found again through a signed cookie, so every page
 * (and every edit they make in the admin) works on that copy and never on
 * the real products, pages or switches.
 *
 * Nothing here ever reads or writes a real store table.
 */

export type DemoProduct = (typeof DEMO_PRODUCTS)[number];

export interface DemoState {
  products: DemoProduct[];
  /** Pages the visitor has edited; a page with no entry shows its built-in text. */
  pages: Record<string, { title: string; body: string }>;
  /** Switch values the visitor has changed; anything missing uses the default. */
  settings: Record<string, boolean | string>;
  /** Homepage wording the visitor has changed (hero and reviews). Missing = the real wording. */
  home?: {
    hero?: { headline: string; paragraph: string; button: string; image: string; imageAlt: string };
    testimonials?: { id: string; name: string; role: string; comment: string }[];
    testimonialsDemoTag?: boolean;
  };
}

const COOKIE = "eco_demo";
const TTL_MS = 12 * 60 * 60 * 1000;

function secret() {
  return process.env.BETTER_AUTH_SECRET || process.env.AUTH_SECRET || "";
}

function sign(id: string) {
  return createHmac("sha256", secret()).update(`demo:${id}`).digest("base64url");
}

function freshState(): DemoState {
  return { products: structuredClone(DEMO_PRODUCTS), pages: {}, settings: {} };
}

/** The demo copy for this visitor, or null when demo mode is off. */
export const getDemo = cache(async (): Promise<{ id: string; state: DemoState } | null> => {
  try {
    if (!secret()) return null;
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!raw) return null;
    const dot = raw.indexOf(".");
    if (dot < 1) return null;
    const id = raw.slice(0, dot);
    const given = Buffer.from(raw.slice(dot + 1));
    const expected = Buffer.from(sign(id));
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

    const [row] = await db.select().from(demoSandboxes).where(eq(demoSandboxes.id, id)).limit(1);
    if (!row || row.expiresAt.getTime() < Date.now()) return null;
    return { id, state: JSON.parse(row.state) as DemoState };
  } catch {
    // Not in a request, the table isn't created yet, bad JSON: treat as "off".
    return null;
  }
});

/** Switch demo mode on (or restart it with fresh sample data). */
export async function startDemo() {
  if (!secret()) throw new Error("Demo mode needs the site secret to be set.");
  const jar = await cookies();
  const oldId = jar.get(COOKIE)?.value.split(".")[0];
  if (oldId) await db.delete(demoSandboxes).where(eq(demoSandboxes.id, oldId));
  // Tidy up anyone's expired copies while we're here.
  await db.delete(demoSandboxes).where(lt(demoSandboxes.expiresAt, new Date()));

  const id = randomBytes(16).toString("hex");
  await db.insert(demoSandboxes).values({
    id,
    state: JSON.stringify(freshState()),
    expiresAt: new Date(Date.now() + TTL_MS),
  });
  jar.set(COOKIE, `${id}.${sign(id)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL_MS / 1000,
  });
}

/** Switch demo mode off and throw the copy away. */
export async function stopDemo() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value.split(".")[0];
  if (id) await db.delete(demoSandboxes).where(eq(demoSandboxes.id, id));
  jar.delete(COOKIE);
}

export async function saveDemoState(id: string, state: DemoState) {
  await db
    .update(demoSandboxes)
    .set({ state: JSON.stringify(state) })
    .where(eq(demoSandboxes.id, id));
}

/** The demo products in the shape the storefront components expect. */
export function demoCatalog(state: DemoState): Product[] {
  return state.products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description || null,
    price: p.price,
    imageUrl: p.imageUrl || null,
    images: p.images ?? [],
    category: p.category,
    rooms: p.rooms ?? [],
    stock: p.stock,
    hasVariants: false,
    featured: Boolean(p.featured),
    plasticWeightKg: p.plasticWeightKg,
    discountPercent: p.discountPercent ?? 0,
    discountReason: p.discountReason ?? "",
    dealEndsAt: p.dealEndsAt ?? null,
    restockAt: p.restockAt ?? null,
    avgRating: null,
    reviewCount: 0,
  }));
}
