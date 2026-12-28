"use server";

import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";
import { demoCatalog, getDemo } from "@/lib/demo/sandbox";

/**
 * How many of each product are in stock right now, for pages that only keep a
 * saved copy of a product (the wishlist). Read only, and the same numbers the
 * shop and product pages show: the real products table, or the visitor's
 * private sample copy while demo mode is on.
 *
 * A product that no longer exists is simply missing from the answer. For a
 * product with colors or sizes `stock` is the total across its options and
 * `hasVariants` is true: those must be added from their own page.
 */
export type LiveStock = { stock: number; hasVariants: boolean };

export async function getLiveStock(productIds: string[]): Promise<Record<string, LiveStock>> {
  const ids = [
    ...new Set(
      (Array.isArray(productIds) ? productIds : []).filter(
        (id): id is string => typeof id === "string" && id.length > 0 && id.length <= 80
      )
    ),
  ].slice(0, 100);
  if (ids.length === 0) return {};

  const out: Record<string, LiveStock> = {};

  const demo = await getDemo();
  if (demo) {
    const wanted = new Set(ids);
    for (const p of demoCatalog(demo.state)) {
      if (wanted.has(p.id)) out[p.id] = { stock: Math.max(0, p.stock), hasVariants: Boolean(p.hasVariants) };
    }
    return out;
  }

  const rows = await db
    .select({ id: products.id, stock: products.stock, hasVariants: products.hasVariants })
    .from(products)
    .where(inArray(products.id, ids));
  for (const row of rows) out[row.id] = { stock: Math.max(0, row.stock), hasVariants: row.hasVariants };
  return out;
}
