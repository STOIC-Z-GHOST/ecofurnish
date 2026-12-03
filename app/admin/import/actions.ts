"use server";

import dns from "node:dns/promises";
import net from "node:net";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { put } from "@vercel/blob";
import { db } from "@/db";
import { products } from "@/db/schema";
import { requireAdmin } from "@/lib/require-admin";
import { getDemo } from "@/lib/demo/sandbox";
import { productsToCsv, type ImportRow } from "@/lib/product-csv";

/**
 * Bulk product import (CSV) and the quick daily edits on the Products list.
 * Admin only, and never in demo mode (this writes the REAL catalog).
 */

export type RowResult = {
  line: number;
  name: string;
  status: "created" | "updated" | "error";
  message: string;
};

const BATCH_MAX = 6;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
// Photos already on hosts the site is allowed to show (see next.config.mjs).
const ALLOWED_HOSTS = [/^images\.unsplash\.com$/i, /\.public\.blob\.vercel-storage\.com$/i];

/* ----------------------------- image handling ----------------------------- */

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return host ? `${proto}://${host}` : (process.env.NEXT_PUBLIC_APP_URL ?? process.env.BETTER_AUTH_URL ?? "");
}

// Never let an import fetch something inside our own network (a "link" to an
// internal address), only the public internet.
function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    if (x.startsWith("::ffff:")) return isPrivateAddress(x.slice(7));
    return x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb");
  }
  return true;
}

async function fileExistsOnSite(path: string): Promise<boolean> {
  try {
    const origin = await siteOrigin();
    if (!origin) return true; // can't check; trust the name
    const res = await fetch(origin + encodeURI(path), { method: "HEAD", signal: AbortSignal.timeout(6000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function downloadAndHost(link: string): Promise<{ url: string } | { error: string }> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return { error: "photo hosting (Vercel Blob) is not set up, so web links can't be copied. Use a file name instead." };
  }
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return { error: `"${link}" is not a valid link` };
  }
  try {
    const addresses = await dns.lookup(url.hostname, { all: true });
    if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
      return { error: `"${url.hostname}" is not a public website` };
    }
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8000), headers: { accept: "image/*" } });
    if (res.status >= 300 && res.status < 400) return { error: `the link for ${url.hostname} redirects somewhere else; use the direct address of the photo` };
    if (!res.ok) return { error: `could not download the photo (the website answered ${res.status})` };
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.includes(type)) return { error: "the link is not a JPEG, PNG or WebP photo" };
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > MAX_IMAGE_BYTES) return { error: "the photo is bigger than 4MB" };

    // Read it in pieces so an enormous file is stopped early.
    const reader = res.body?.getReader();
    if (!reader) return { error: "the photo could not be read" };
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        return { error: "the photo is bigger than 4MB" };
      }
      chunks.push(value);
    }
    const bytes = Buffer.concat(chunks);
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    const base = decodeURIComponent(url.pathname.split("/").pop() ?? "").replace(/\.[a-z0-9]+$/i, "").replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 60) || "photo";
    const blob = await put(`products/${base}.${ext}`, bytes, { access: "public", addRandomSuffix: true, contentType: type });
    return { url: blob.url };
  } catch (err) {
    console.error("Import: photo download failed:", err);
    return { error: `could not download the photo from ${url.hostname}` };
  }
}

/** Turns what was written in the "image" cell into an address the shop can show. */
async function resolveImage(value: string): Promise<{ url: string } | { error: string }> {
  const v = value.trim();
  if (/^http:\/\//i.test(v)) return { error: `"${v}" is not secure; use an https:// link` };
  if (/^https:\/\//i.test(v)) {
    let host = "";
    try {
      host = new URL(v).hostname;
    } catch {
      return { error: `"${v}" is not a valid link` };
    }
    if (ALLOWED_HOSTS.some((re) => re.test(host))) return { url: v };
    return downloadAndHost(v);
  }
  // A file that ships with the site: either a bare file name or /images/...
  let path: string;
  if (v.startsWith("/")) {
    if (!v.startsWith("/images/") || v.includes("..")) return { error: `"${v}" must be a link, or a file in /images/` };
    path = v;
  } else {
    if (!/^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,100}$/.test(v) || !IMAGE_EXT.test(v)) {
      return { error: `"${v}" is not a photo link or a .jpg, .png or .webp file name` };
    }
    path = `/images/products/${v}`;
  }
  if (!(await fileExistsOnSite(path))) {
    return { error: `the photo file "${v}" was not found on the site (put it in public/images/products/ and redeploy first)` };
  }
  return { url: path };
}

/* ------------------------------- the import ------------------------------- */

async function importOne(
  row: ImportRow,
  updateExisting: boolean,
  existing: Map<string, { id: string; hasVariants: boolean }>
): Promise<RowResult> {
  const base = { line: row.line, name: row.name };
  try {
    if (row.errors.length > 0) return { ...base, status: "error", message: row.errors.join("; ") };
    const found = existing.get(row.name.toLowerCase());

    // Photos first, so a bad photo stops the row before anything is saved.
    let imageUrl: string | undefined;
    if (row.image) {
      const r = await resolveImage(row.image);
      if ("error" in r) return { ...base, status: "error", message: `cover photo: ${r.error}` };
      imageUrl = r.url;
    }
    let extra: string[] | undefined;
    if (row.extraImages?.length) {
      const resolved = await Promise.all(row.extraImages.map(resolveImage));
      const bad = resolved.find((r) => "error" in r);
      if (bad && "error" in bad) return { ...base, status: "error", message: `extra photo: ${bad.error}` };
      extra = resolved.map((r) => ("url" in r ? r.url : ""));
    }

    if (found) {
      if (!updateExisting) return { ...base, status: "error", message: "already exists (tick \"update existing products\" to change it)" };
      const set: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
      if (row.description !== undefined) set.description = row.description;
      if (row.price !== undefined) set.price = row.price;
      // A product with colors/sizes gets its stock from those options, so the
      // import leaves its stock alone.
      if (row.stock !== undefined && !found.hasVariants) set.stock = row.stock;
      if (row.category !== undefined) set.category = row.category;
      if (row.rooms !== undefined) set.rooms = row.rooms;
      if (row.plasticWeightKg !== undefined) set.plasticWeightKg = row.plasticWeightKg;
      if (row.featured !== undefined) set.featured = row.featured;
      if (row.discountPercent !== undefined) set.discountPercent = row.discountPercent;
      if (row.discountReason !== undefined) set.discountReason = row.discountReason;
      if (imageUrl !== undefined) set.imageUrl = imageUrl;
      if (extra !== undefined) set.images = extra;
      await db.update(products).set(set).where(eq(products.id, found.id));
      const note = row.stock !== undefined && found.hasVariants ? " (stock not changed: it comes from the product's options)" : "";
      return { ...base, status: "updated", message: `updated${note}` };
    }

    if (row.price === undefined) return { ...base, status: "error", message: "a new product needs a price" };
    if (row.category === undefined) return { ...base, status: "error", message: "a new product needs a category" };
    await db.insert(products).values({
      name: row.name,
      description: row.description ?? "",
      price: row.price,
      stock: row.stock ?? 0,
      category: row.category,
      rooms: row.rooms ?? [],
      plasticWeightKg: row.plasticWeightKg ?? "0.00",
      featured: row.featured ?? false,
      discountPercent: row.discountPercent ?? 0,
      discountReason: row.discountReason ?? "",
      imageUrl: imageUrl ?? null,
      images: extra ?? [],
    });
    // Remember it, so the same name later in this file would be caught.
    return { ...base, status: "created", message: imageUrl ? "created" : "created (no photo yet)" };
  } catch (err) {
    console.error("Import row failed:", err);
    return { ...base, status: "error", message: "could not be saved" };
  }
}

/** Imports one small batch of rows. The screen calls this repeatedly. */
export async function importProductBatch(rows: ImportRow[], updateExisting: boolean): Promise<RowResult[]> {
  await requireAdmin();
  if (await getDemo()) {
    return rows.map((r) => ({ line: r.line, name: r.name, status: "error" as const, message: "import is off in demo mode" }));
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > BATCH_MAX) {
    throw new Error(`Send between 1 and ${BATCH_MAX} rows at a time.`);
  }

  const all = await db.select({ id: products.id, name: products.name, hasVariants: products.hasVariants }).from(products);
  const existing = new Map(all.map((p) => [p.name.toLowerCase(), { id: p.id, hasVariants: p.hasVariants }]));
  const results = await Promise.all(rows.map((row) => importOne(row, updateExisting, existing)));
  revalidatePath("/", "layout");
  return results;
}

/* ------------------------------ CSV download ------------------------------ */

export async function exportProductsCsv(): Promise<string> {
  await requireAdmin();
  const rows = await db.select().from(products).orderBy(sql`${products.name} asc`);
  return productsToCsv(rows);
}

/* --------------------------- quick daily edits --------------------------- */

type QuickEdit = { price?: string; stock?: number; featured?: boolean };

export async function quickUpdateProduct(id: string, edit: QuickEdit) {
  await requireAdmin();
  if (await getDemo()) return { success: false as const, error: "Quick edit is off in demo mode." };

  const set: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };
  if (edit.price !== undefined) {
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(edit.price)) return { success: false as const, error: "Price must be a number like 4500 or 4500.00." };
    set.price = edit.price;
  }
  if (edit.stock !== undefined) {
    if (!Number.isInteger(edit.stock) || edit.stock < 0 || edit.stock > 1_000_000) return { success: false as const, error: "Stock must be a whole number of 0 or more." };
    const [row] = await db.select({ hasVariants: products.hasVariants }).from(products).where(eq(products.id, id)).limit(1);
    if (!row) return { success: false as const, error: "Product not found." };
    if (row.hasVariants) return { success: false as const, error: "This product's stock comes from its options. Edit it on the product page." };
    set.stock = edit.stock;
  }
  if (edit.featured !== undefined) set.featured = edit.featured;

  // .returning() so a product that was deleted in another tab is reported,
  // instead of showing a green tick for a save that changed nothing.
  const changed = await db.update(products).set(set).where(eq(products.id, id)).returning({ id: products.id });
  if (changed.length === 0) return { success: false as const, error: "Product not found. It may have been deleted." };
  revalidatePath("/", "layout");
  return { success: true as const };
}
