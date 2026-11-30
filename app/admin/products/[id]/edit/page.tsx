import { getDemo } from "@/lib/demo/sandbox";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { products } from "@/db/schema";
import { ProductForm } from "@/components/admin/product-form";
import { getVariantsForProduct } from "@/lib/variants";
import { requireAdminViewPage } from "@/lib/require-admin";
import { demoCategories, getDemoProduct } from "@/lib/demo-data";
import { SandboxProductForm } from "@/components/admin/sandbox/SandboxProductForm";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function EditProductPage({ params }: Props) {
  const { isGuest } = await requireAdminViewPage("guestProducts");
  const { id } = await params;

  // Demo mode: edit one of the visitor's private sample products.
  const demo = await getDemo();
  if (demo) {
    const found = demo.state.products.find((p) => p.id === id);
    if (!found) notFound();
    const { id: demoId, ...initial } = found;
    return (
      <div>
        <h2 className="mb-6 text-lg font-semibold">Edit {found.name}</h2>
        <ProductForm
          demo
          productId={demoId}
          existingCategories={[...new Set(demo.state.products.map((p) => p.category))].sort()}
          initial={{ ...initial, description: initial.description ?? "" }}
        />
      </div>
    );
  }

  // A guest edits a MADE-UP product, found without the database.
  if (isGuest) {
    const demo = getDemoProduct(id);
    if (!demo) notFound();
    const { id: demoId, ...initial } = demo;
    return (
      <div>
        <h2 className="mb-6 text-lg font-semibold">Edit {demo.name}</h2>
        <SandboxProductForm
          productId={demoId}
          existingCategories={demoCategories()}
          initial={{ ...initial, description: initial.description ?? "" }}
        />
      </div>
    );
  }

  const [product] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  if (!product) notFound();

  const variants = product.hasVariants ? await getVariantsForProduct(product.id) : [];
  const variantInputs = variants.map((v) => ({
    id: v.id,
    color: v.color,
    size: v.size,
    priceDelta: v.priceDelta,
    stock: v.stock,
    imageUrl: v.imageUrl,
  }));

  const rows = await db.selectDistinct({ category: products.category }).from(products);
  const existingCategories = rows.map((r) => r.category).sort();

  return (
    <div>
      <h2 className="mb-6 text-lg font-semibold">Edit {product.name}</h2>
      {isGuest ? (
        <SandboxProductForm
          productId={product.id}
          existingCategories={existingCategories}
          initial={{
          name: product.name,
          description: product.description ?? "",
          price: product.price,
          imageUrl: product.imageUrl ?? "",
          images: product.images,
          category: product.category,
          rooms: product.rooms,
          stock: product.stock,
          plasticWeightKg: product.plasticWeightKg,
          featured: product.featured,
          discountPercent: product.discountPercent,
          discountReason: product.discountReason ?? "",
          dealEndsAt: product.dealEndsAt ? product.dealEndsAt.toISOString() : null,
          restockAt: product.restockAt ? product.restockAt.toISOString() : null,
          variants: variantInputs,
        }}
        />
      ) : (
        <ProductForm
          productId={product.id}
          existingCategories={existingCategories}
          initial={{
          name: product.name,
          description: product.description ?? "",
          price: product.price,
          imageUrl: product.imageUrl ?? "",
          images: product.images,
          category: product.category,
          rooms: product.rooms,
          stock: product.stock,
          plasticWeightKg: product.plasticWeightKg,
          featured: product.featured,
          discountPercent: product.discountPercent,
          discountReason: product.discountReason ?? "",
          dealEndsAt: product.dealEndsAt ? product.dealEndsAt.toISOString() : null,
          restockAt: product.restockAt ? product.restockAt.toISOString() : null,
          variants: variantInputs,
        }}
        />
      )}
    </div>
  );
}
