import { getDemo } from "@/lib/demo/sandbox";
import ProductsQuickTable from "@/components/admin/ProductsQuickTable";
import { DemoProductsTable } from "@/components/admin/demo/DemoProductsTable";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { db } from "@/db";
import { products } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { requireAdminViewPage } from "@/lib/require-admin";
import { DEMO_PRODUCTS } from "@/lib/demo-data";
import { SandboxProductsTable } from "@/components/admin/sandbox/SandboxProductsTable";

export default async function AdminProductsPage() {
  const { isGuest } = await requireAdminViewPage("guestProducts");

  // Demo mode (switched on from the home page): the visitor's own private
  // sample products, for guests and admins alike. No real product is read.
  const demo = await getDemo();
  if (demo) {
    return (
      <DemoProductsTable
        rows={demo.state.products.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          stock: p.stock,
        }))}
      />
    );
  }

  // A read-only guest gets a list of MADE-UP products (the database is not
  // touched for them) with a browser-only sandbox laid over it: Edit / New /
  // Delete work for them, but only on their own screen.
  if (isGuest) {
    return (
      <SandboxProductsTable
        rows={DEMO_PRODUCTS.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          stock: p.stock,
        }))}
      />
    );
  }

  const allProducts = await db.select().from(products);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Products ({allProducts.length})</h2>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link href="/admin/products/import" />} nativeButton={false}>
            <Upload className="h-4 w-4" />
            Import CSV
          </Button>
          <Button render={<Link href="/admin/products/new" />} nativeButton={false}>
            <Plus className="h-4 w-4" />
            New product
          </Button>
        </div>
      </div>

      <ProductsQuickTable
        rows={allProducts.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          stock: p.stock,
          hasVariants: p.hasVariants,
          featured: p.featured,
        }))}
      />
    </div>
  );
}
