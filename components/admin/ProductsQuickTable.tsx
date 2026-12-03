"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Loader2, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { quickUpdateProduct } from "@/app/admin/import/actions";
import { DeleteProductButton } from "@/components/admin/delete-product-button";

export interface QuickRow {
  id: string;
  name: string;
  category: string;
  price: string;
  stock: number;
  hasVariants: boolean;
  featured: boolean;
}

const selectAll = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();

// One small editable number. Press Enter or click away to save it; if it
// can't be saved it goes back to what it was and says why.
function QuickNumber({
  rowId,
  field,
  value,
  readOnlyReason,
  width,
}: {
  rowId: string;
  field: "price" | "stock";
  value: string;
  readOnlyReason?: string;
  width: string;
}) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "done">("idle");

  async function commit() {
    const next = text.trim();
    if (next === saved) return;
    // An emptied box would otherwise save as 0 (stock) or fail (price).
    // Put the old value back instead.
    if (next === "") {
      setText(saved);
      return;
    }
    setState("saving");
    const result = await quickUpdateProduct(rowId, field === "price" ? { price: next } : { stock: Number(next) });
    if (!result.success) {
      toast.error(result.error);
      setText(saved);
      setState("idle");
      return;
    }
    setSaved(next);
    setState("done");
    setTimeout(() => setState("idle"), 1500);
  }

  if (readOnlyReason) {
    return (
      <span title={readOnlyReason} className="text-muted-foreground">
        {value}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Input
        inputMode={field === "price" ? "decimal" : "numeric"}
        value={text}
        onFocus={selectAll}
        onChange={(e) => setText(field === "price" ? e.target.value.replace(/^0+(?=\d)/, "") : e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            setText(saved);
            e.currentTarget.blur();
          }
        }}
        aria-label={field === "price" ? "Price" : "Stock"}
        className={`h-8 ${width} px-2 text-sm ${field === "stock" && Number(text) <= 3 ? "text-destructive" : ""}`}
      />
      <span className="w-4">
        {state === "saving" && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
        {state === "done" && <Check className="size-4 text-emerald-700 dark:text-emerald-400" />}
      </span>
    </span>
  );
}

function FeaturedStar({ rowId, initial }: { rowId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={on ? "Remove from Featured products" : "Add to Featured products"}
      aria-pressed={on}
      onClick={() =>
        start(async () => {
          const next = !on;
          const result = await quickUpdateProduct(rowId, { featured: next });
          if (!result.success) toast.error(result.error);
          else setOn(next);
        })
      }
      className="rounded-md p-1.5 hover:bg-muted disabled:opacity-60"
    >
      <Star className={`size-4 ${on ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`} />
    </button>
  );
}

// The Products list for daily work: search, change a price or a stock number
// right in the row, star a product to feature it. Anything bigger (photos,
// options, descriptions) is still on each product's Edit page.
export default function ProductsQuickTable({ rows }: { rows: QuickRow[] }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)) : rows;

  return (
    <div>
      <div className="relative mb-4 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products…"
          className="pl-9"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-border/60">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-muted-foreground">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Category</th>
              <th className="p-3">Price (ETB)</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Featured</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id} className="border-t border-border/60">
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3 text-muted-foreground">{p.category}</td>
                <td className="p-3"><QuickNumber rowId={p.id} field="price" value={p.price} width="w-28" /></td>
                <td className="p-3">
                  <QuickNumber
                    rowId={p.id}
                    field="stock"
                    value={String(p.stock)}
                    width="w-20"
                    readOnlyReason={p.hasVariants ? "Stock comes from this product's options. Edit it on the product page." : undefined}
                  />
                </td>
                <td className="p-3"><FeaturedStar rowId={p.id} initial={p.featured} /></td>
                <td className="p-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" render={<Link href={`/admin/products/${p.id}/edit`} />} nativeButton={false}>
                      Edit
                    </Button>
                    <DeleteProductButton productId={p.id} productName={p.name} />
                  </div>
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No products match &quot;{query}&quot;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Type a new price or stock number and press Enter (or click away) to save it. The star adds a product to the homepage Featured row.
      </p>
    </div>
  );
}
