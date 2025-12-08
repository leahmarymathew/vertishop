"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

interface VariantOption {
  id: string;
  sku: string;
  label: string;
  priceInCents: number;
  compareAtPriceInCents: number | null;
  inventoryCount: number;
  attributes: Record<string, string> | null;
}

interface ProductDetails {
  id: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  tags: string[] | null;
  merchant: {
    name: string;
    slug: string;
    avatarUrl: string | null;
  };
  variants: VariantOption[];
}

interface ProductDrawerProps {
  productId: string;
  onClose: () => void;
}

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export default function ProductDrawer({
  productId,
  onClose,
}: ProductDrawerProps) {
  const [product, setProduct] = useState<ProductDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null
  );
  const [addedToCart, setAddedToCart] = useState(false);

  const drawerRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);
  const dragCurrentY = useRef<number | null>(null);

  // Fetch product details
  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/products/${productId}`);
        if (!res.ok) throw new Error("Failed to load product");
        const data = (await res.json()) as ProductDetails;
        setProduct(data);
        if (data.variants.length > 0) {
          setSelectedVariantId(data.variants[0].id);
        }
      } catch (err) {
        console.error("[ProductDrawer] Load failed:", err);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [productId]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // Swipe-down to dismiss
  function handleTouchStart(e: React.TouchEvent) {
    dragStartY.current = e.touches[0].clientY;
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (dragStartY.current === null) return;
    dragCurrentY.current = e.touches[0].clientY;
    const delta = dragCurrentY.current - dragStartY.current;
    if (delta > 0 && drawerRef.current) {
      drawerRef.current.style.transform = `translateY(${delta}px)`;
    }
  }

  function handleTouchEnd() {
    const delta =
      dragCurrentY.current !== null && dragStartY.current !== null
        ? dragCurrentY.current - dragStartY.current
        : 0;

    if (delta > 100) {
      onClose();
    } else if (drawerRef.current) {
      drawerRef.current.style.transform = "";
    }

    dragStartY.current = null;
    dragCurrentY.current = null;
  }

  const selectedVariant = product?.variants.find(
    (v) => v.id === selectedVariantId
  );

  function handleAddToCart() {
    if (!selectedVariant) return;
    // Queue for background sync if offline
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then((reg) => {
        if ("sync" in reg) {
          const cartData = {
            variantId: selectedVariant.id,
            productId,
            quantity: 1,
            timestamp: Date.now(),
          };
          localStorage.setItem(
            `cart_pending_${Date.now()}`,
            JSON.stringify(cartData)
          );
          (reg as ServiceWorkerRegistration & { sync: { register(tag: string): Promise<void> } }).sync.register("sync-cart");
        }
      });
    }
    setAddedToCart(true);
    setTimeout(() => setAddedToCart(false), 2000);
  }

  // Collect unique attribute keys for swatch groups
  const attributeKeys =
    product?.variants
      .flatMap((v) => Object.keys(v.attributes ?? {}))
      .filter((key, i, arr) => arr.indexOf(key) === i) ?? [];

  return (
    <>
      {/* Backdrop */}
      <div
        className="drawer-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div
        ref={drawerRef}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Product details"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{ transition: "transform 0.2s ease" }}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-slate-600 rounded-full" />
        </div>

        {isLoading ? (
          <div className="px-5 py-8 space-y-4">
            <div className="h-6 bg-slate-700 rounded animate-pulse w-3/4" />
            <div className="h-4 bg-slate-700 rounded animate-pulse w-1/2" />
            <div className="h-24 bg-slate-700 rounded animate-pulse" />
          </div>
        ) : product ? (
          <div className="px-5 pb-8">
            {/* Product thumbnail + title */}
            <div className="flex gap-4 py-4">
              {product.thumbnailUrl && (
                <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-700 flex-shrink-0">
                  <Image
                    src={product.thumbnailUrl}
                    alt={product.title}
                    fill
                    className="object-cover"
                    sizes="80px"
                  />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h2 className="text-white font-semibold text-lg leading-tight">
                  {product.title}
                </h2>
                <p className="text-slate-400 text-sm mt-1">
                  by {product.merchant.name}
                </p>
                {selectedVariant && (
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-white font-bold text-xl">
                      {formatPrice(selectedVariant.priceInCents)}
                    </span>
                    {selectedVariant.compareAtPriceInCents && (
                      <span className="text-slate-500 line-through text-sm">
                        {formatPrice(selectedVariant.compareAtPriceInCents)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Description */}
            {product.description && (
              <p className="text-slate-300 text-sm leading-relaxed mb-5">
                {product.description}
              </p>
            )}

            {/* Variant selectors */}
            {attributeKeys.map((attrKey) => {
              const uniqueValues = [
                ...new Set(
                  product.variants
                    .map((v) => v.attributes?.[attrKey])
                    .filter(Boolean) as string[]
                ),
              ];

              return (
                <div key={attrKey} className="mb-5">
                  <p className="text-slate-400 text-xs font-medium uppercase tracking-wide mb-2">
                    {attrKey}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {uniqueValues.map((value) => {
                      const matchingVariant = product.variants.find(
                        (v) => v.attributes?.[attrKey] === value
                      );
                      const isSelected =
                        matchingVariant?.id === selectedVariantId;
                      const isOutOfStock =
                        (matchingVariant?.inventoryCount ?? 0) === 0;

                      return (
                        <button
                          key={value}
                          onClick={() => {
                            if (matchingVariant) {
                              setSelectedVariantId(matchingVariant.id);
                            }
                          }}
                          disabled={isOutOfStock}
                          className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                            isSelected
                              ? "bg-brand-600 border-brand-500 text-white"
                              : isOutOfStock
                              ? "border-slate-700 text-slate-600 cursor-not-allowed"
                              : "border-slate-600 text-slate-300 hover:border-slate-400"
                          }`}
                        >
                          {value}
                          {isOutOfStock && (
                            <span className="ml-1 text-xs text-slate-500">
                              (out)
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Inventory warning */}
            {selectedVariant &&
              selectedVariant.inventoryCount > 0 &&
              selectedVariant.inventoryCount <= 5 && (
                <p className="text-amber-400 text-sm mb-4 flex items-center gap-1.5">
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  Only {selectedVariant.inventoryCount} left in stock
                </p>
              )}

            {/* Tags */}
            {product.tags && product.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-6">
                {product.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs text-slate-400 bg-slate-800 rounded-full px-2.5 py-0.5"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* CTA buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleAddToCart}
                disabled={
                  !selectedVariant || selectedVariant.inventoryCount === 0
                }
                className={`flex-1 py-3.5 rounded-xl font-semibold text-base transition-all ${
                  addedToCart
                    ? "bg-green-600 text-white"
                    : selectedVariant && selectedVariant.inventoryCount > 0
                    ? "bg-brand-600 hover:bg-brand-500 active:scale-95 text-white"
                    : "bg-slate-700 text-slate-500 cursor-not-allowed"
                }`}
              >
                {addedToCart ? "Added to Cart!" : "Add to Cart"}
              </button>
              <button
                disabled={
                  !selectedVariant || selectedVariant.inventoryCount === 0
                }
                className="flex-1 py-3.5 rounded-xl font-semibold text-base bg-white text-slate-900 hover:bg-slate-100 active:scale-95 transition-all disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed"
              >
                Buy Now
              </button>
            </div>
          </div>
        ) : (
          <div className="px-5 py-12 text-center text-slate-400">
            <p>Failed to load product details.</p>
          </div>
        )}
      </div>
    </>
  );
}
