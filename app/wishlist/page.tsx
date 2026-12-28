"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Heart, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWishlist, type WishlistItem } from "@/lib/wishlist-context";
import { useCart, useCartRoom } from "@/lib/cart-context";
import { useEffectiveStock } from "@/lib/use-effective-stock";
import { getLiveStock, type LiveStock } from "@/app/actions/stock";
import { formatPrice, type Currency } from "@/lib/currency";
import { useSession } from "@/lib/auth-client";
import { showCartToast } from "@/components/ui/cart-toast";

/**
 * The Add to Cart button for one wishlist row. A wishlist only keeps a saved
 * copy of the product, so the stock comes from the shop (`liveStock`), the same
 * number the product page shows. Until that has arrived the button waits, and
 * it never lets the cart hold more than is in stock.
 */
function WishlistAddButton({
  item,
  live,
  checking,
  failed,
}: {
  item: WishlistItem;
  /** Current stock, or undefined when the product is gone or not looked up yet. */
  live: LiveStock | undefined;
  checking: boolean;
  failed: boolean;
}) {
  const { addItem } = useCart();
  const liveStock = live?.stock;
  const effectiveStock = useEffectiveStock(item.productId, liveStock ?? 0);
  const { allInCart, ready } = useCartRoom(item.productId, effectiveStock);

  // Stock could not be checked: send them to the product page instead of guessing.
  if (failed) {
    return (
      <Button variant="outline" size="sm" render={<Link href={`/products/${item.productId}`} />} nativeButton={false}>
        View product
      </Button>
    );
  }

  // Saved before the product got colors or sizes: it has to be chosen on its page.
  if (live?.hasVariants) {
    return (
      <Button variant="outline" size="sm" render={<Link href={`/products/${item.productId}`} />} nativeButton={false}>
        <ShoppingCart className="h-4 w-4" />
        Choose options
      </Button>
    );
  }

  const gone = !checking && liveStock === undefined;
  const soldOut = !checking && liveStock !== undefined && effectiveStock <= 0;

  function handleAdd() {
    if (checking || !ready || liveStock === undefined) return;
    const added = addItem({
      productId: item.productId,
      name: item.name,
      price: item.price,
      imageUrl: item.imageUrl,
      stock: effectiveStock,
    });
    if (added > 0) showCartToast({ name: item.name, imageUrl: item.imageUrl });
    else toast.info(`All ${effectiveStock} in stock are already in your cart`);
  }

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={checking || !ready || gone || soldOut || allInCart}
      onClick={handleAdd}
    >
      {gone ? (
        "No longer available"
      ) : soldOut ? (
        "Out of Stock"
      ) : allInCart ? (
        <>
          <Check className="h-4 w-4" />
          All in cart
        </>
      ) : (
        <>
          <ShoppingCart className="h-4 w-4" />
          Add to Cart
        </>
      )}
    </Button>
  );
}

export default function WishlistPage() {
  const { items, removeItem } = useWishlist();
  const { data: session } = useSession();
  const currency = (session?.user?.preferredCurrency as Currency | undefined) || "ETB";

  // Current stock of everything on the wishlist (see WishlistAddButton).
  const [liveStock, setLiveStock] = useState<Record<string, LiveStock> | null>(null);
  const [lookupFailed, setLookupFailed] = useState(false);
  const idsKey = items.map((i) => i.productId).join(",");
  useEffect(() => {
    if (!idsKey) return;
    let cancelled = false;
    getLiveStock(idsKey.split(","))
      .then((result) => {
        if (cancelled) return;
        setLookupFailed(false);
        setLiveStock(result);
      })
      .catch(() => {
        if (!cancelled) setLookupFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  if (items.length === 0) {
    return (
      <div className="container mx-auto max-w-3xl px-4 py-24 text-center">
        <Heart className="mx-auto h-10 w-10 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-semibold">Your wishlist is empty</h1>
        <p className="mt-2 text-muted-foreground">
          Tap the heart on anything you like to save it here.
        </p>
        <Button className="mt-6" render={<Link href="/" />} nativeButton={false}>
          Back to shop
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl px-4 py-10">
      <h1 className="mb-8 text-3xl font-extrabold tracking-tight">Your Wishlist</h1>

      <div className="space-y-4">
        {items.map((item) => (
          <div
            key={item.productId}
            className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 p-4"
          >
            <Link
              href={`/products/${item.productId}`}
              className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted"
            >
              <Image
                src={item.imageUrl || "/placeholder.jpg"}
                alt={item.name}
                fill
                className="object-cover"
                sizes="80px"
              />
            </Link>

            <div className="min-w-[140px] flex-1">
              <Link
                href={`/products/${item.productId}`}
                className="line-clamp-1 font-medium hover:underline"
              >
                {item.name}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                {formatPrice(item.price, currency)}
              </p>
            </div>

            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-normal">
              {item.hasVariants ? (
                <Button variant="outline" size="sm" render={<Link href={`/products/${item.productId}`} />} nativeButton={false}>
                  <ShoppingCart className="h-4 w-4" />
                  Choose options
                </Button>
              ) : (
                <WishlistAddButton
                  item={item}
                  live={liveStock?.[item.productId]}
                  checking={liveStock === null && !lookupFailed}
                  failed={lookupFailed}
                />
              )}

              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-destructive"
                onClick={() => removeItem(item.productId)}
                aria-label={`Remove ${item.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
