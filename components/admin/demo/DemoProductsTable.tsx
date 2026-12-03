"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/currency";
import { demoDeleteProduct } from "@/app/actions/demo";

export type DemoProductRow = { id: string; name: string; category: string; price: string; stock: number };

// The Products list while demo mode is on: the visitor's own sample products.
// Delete really removes them from that private copy (and from the demo shop).
export function DemoProductsTable({ rows }: { rows: DemoProductRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function remove(row: DemoProductRow) {
    if (!window.confirm(`Delete "${row.name}" from your sample shop?`)) return;
    start(async () => {
      const result = await demoDeleteProduct(row.id);
      if (!result.success) toast.error(result.error);
      else toast.success("Deleted from your sample shop");
      router.refresh();
    });
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Products ({rows.length})</h2>
        <Button render={<Link href="/admin/products/new" />} nativeButton={false}>
          <Plus className="h-4 w-4" />
          New product
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border/60">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-muted-foreground">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Category</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-border/60">
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3 text-muted-foreground">{p.category}</td>
                <td className="p-3">{formatPrice(p.price, "ETB")}</td>
                <td className="p-3">
                  <span className={p.stock <= 3 ? "text-destructive" : ""}>{p.stock}</span>
                </td>
                <td className="p-3 text-right">
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      render={<Link href={`/admin/products/${p.id}/edit`} />}
                      nativeButton={false}
                    >
                      Edit
                    </Button>
                    <Button variant="outline" size="sm" disabled={pending} onClick={() => remove(p)}>
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  No products in your demo. Add one, or use Reset demo in the bar at the top.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
