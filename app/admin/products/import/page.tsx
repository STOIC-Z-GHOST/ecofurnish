import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAdminPage } from "@/lib/require-admin";
import { getDemo } from "@/lib/demo/sandbox";
import ProductImporter from "@/components/admin/ProductImporter";

// Copying many photos from web links can take a while.
export const maxDuration = 60;

export default async function ImportProductsPage() {
  // Real admins only: this writes the real catalog.
  await requireAdminPage();
  const demo = await getDemo();

  return (
    <div>
      <Link
        href="/admin/products"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Products
      </Link>
      <h2 className="mb-2 text-lg font-semibold">Import products from a CSV file</h2>
      {demo ? (
        <p className="max-w-2xl text-sm text-muted-foreground">
          Importing changes your real catalog, so it is switched off while demo mode is on. Turn demo
          mode off from the bar at the top first.
        </p>
      ) : (
        <ProductImporter />
      )}
    </div>
  );
}
