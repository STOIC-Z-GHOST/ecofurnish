import { demoCatalog, getDemo } from "@/lib/demo/sandbox";
import { getRealSiteSettings } from "@/lib/site-settings";
import { and, eq, ne } from "drizzle-orm";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { NAV_HOVER_LINK } from "@/components/layout/navbar/nav-hover";
import { db } from "@/db";
import { products } from "@/db/schema";
import { siteConfig } from "@/config/site";
import { auth } from "@/lib/auth";
import { runAutoRestock } from "@/lib/auto-restock";
import { attachRatings, getReviewsForProduct, canReviewProduct, getMyReviewForProduct } from "@/lib/reviews-queries";
import ProductDetails from "@/components/product/details/ProductDetails";
import { getVariantsForProduct } from "@/lib/variants";
import ProductReviews from "@/components/product/ProductReviews";
import RelatedProducts from "@/components/product/RelatedProducts";
import { RecordProductView } from "@/components/product/RecordProductView";

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

type ProductRow = typeof products.$inferSelect;

async function getProductForPage(id: string) {
  // Demo mode: the visitor's private sample product, not a database row.
  const demo = await getDemo();
  if (demo) {
    return demoCatalog(demo.state).find((p) => p.id === id) as unknown as ProductRow | undefined;
  }
  const [product] = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return product;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product = await getProductForPage(id);

  // Falls back to the default site metadata (set in app/layout.tsx) if the
  // product doesn't exist — the page itself calls notFound() separately.
  if (!product) return {};

  const title = `${product.name}, ${siteConfig.name}`;
  const description =
    product.description ?? `${product.name}, sustainable furniture from ${siteConfig.name}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: product.imageUrl ? [{ url: product.imageUrl }] : undefined,
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: product.imageUrl ? [product.imageUrl] : undefined,
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;

  // Refill anything that's been sold out long enough before reading it.
  const demo = await getDemo();
  if (!demo) await runAutoRestock();
  const product = await getProductForPage(id);
  if (!product) notFound();

  // Same category, excluding this product itself, one indexed query.
  const related: ProductRow[] = demo
    ? (demoCatalog(demo.state)
        .filter((p) => p.category === product.category && p.id !== product.id)
        .slice(0, 4) as unknown as ProductRow[])
    : await db
        .select()
        .from(products)
        .where(and(eq(products.category, product.category), ne(products.id, product.id)))
        .limit(4);

  // Demo products have no reviews, variants or ratings.
  const noRatings = <T extends object>(rows: T[]) =>
    rows.map((r) => ({ ...r, avgRating: null as number | null, reviewCount: 0 }));
  const [[productWithRating], relatedWithRatings, productReviews, session, variants] = await Promise.all([
    demo ? noRatings([product]) : attachRatings([product]),
    demo ? noRatings(related) : attachRatings(related),
    demo ? Promise.resolve([] as Awaited<ReturnType<typeof getReviewsForProduct>>) : getReviewsForProduct(id),
    auth.api.getSession({ headers: await headers() }),
    product.hasVariants && !demo ? getVariantsForProduct(id) : Promise.resolve([]),
  ]);

  const userId = session?.user?.id;
  const [canReview, myExistingReview] = userId && !demo
    ? await Promise.all([canReviewProduct(userId, id), getMyReviewForProduct(userId, id)])
    : [false, null];

  return (
    <main className="container mx-auto px-4 py-16 sm:py-20">
      {/* Fixed instead of inline so it's still reachable while scrolled deep
          into the page, same neumorphic pill as the Home/Shop/etc. nav
          buttons (NAV_HOVER_LINK), not a separate one-off style. Sits just
          under the sticky navbar (which is h-16/h-20 + z-50) so it never
          overlaps it.

          !fixed, not plain fixed: NAV_HOVER_LINK's own base styling
          includes `relative` (it needs a positioning context for its own
          hover effects). `.relative` and `.fixed` are equal-specificity
          utilities, and Tailwind generates them alphabetically, so
          `.relative` comes after `.fixed` in the stylesheet and silently
          wins, leaving the button positioned in normal document flow
          instead of pinned to the viewport. The `!` forces this fixed to
          win regardless of generation order, the same reason !inline-flex
          is used below to override NAV_HOVER_LINK's own `block`. */}
      <Link
        href="/"
        className={`${NAV_HOVER_LINK} !fixed left-4 top-[4.5rem] z-40 !inline-flex items-center gap-1.5 sm:left-6 sm:top-24`}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to catalog
      </Link>

      <ProductDetails product={productWithRating} variants={variants} />

      <RecordProductView product={productWithRating} />

      <ProductReviews
        productId={id}
        reviews={productReviews}
        canReview={canReview && (await getRealSiteSettings()).reviewsOpen}
        myExistingReview={
          myExistingReview ? { rating: myExistingReview.rating, comment: myExistingReview.comment } : null
        }
      />

      <RelatedProducts products={relatedWithRatings} category={product.category} />
    </main>
  );
}
