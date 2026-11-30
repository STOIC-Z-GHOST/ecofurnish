import { getDemo } from "@/lib/demo/sandbox";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ProductForm } from "@/components/admin/product-form";
import { requireAdminViewPage } from "@/lib/require-admin";
import { demoCategories } from "@/lib/demo-data";
import { SandboxProductForm } from "@/components/admin/sandbox/SandboxProductForm";

export default async function NewProductPage() {
  const { isGuest } = await requireAdminViewPage("guestProducts");

  // Demo mode: a new product goes into the visitor's private demo shop.
  const demo = await getDemo();
  if (demo) {
    return (
      <div>
        <h2 className="mb-6 text-lg font-semibold">New product</h2>
        <ProductForm demo existingCategories={[...new Set(demo.state.products.map((p) => p.category))].sort()} />
      </div>
    );
  }
  // Guests never touch the database: their category list is made up too.
  const existingCategories = isGuest
    ? demoCategories()
    : (await db.selectDistinct({ category: products.category }).from(products))
        .map((r) => r.category)
        .sort();

  return (
    <div>
      <h2 className="mb-6 text-lg font-semibold">New product</h2>
      {isGuest ? (
        <SandboxProductForm existingCategories={existingCategories} />
      ) : (
        <ProductForm existingCategories={existingCategories} />
      )}
    </div>
  );
}
