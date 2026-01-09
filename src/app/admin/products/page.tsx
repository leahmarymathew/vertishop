import { db } from "@/lib/db";
import { products, merchants, variants } from "@/db/schema";
import { eq, count, min, max, desc } from "drizzle-orm";
import Image from "next/image";

export const dynamic = "force-dynamic";

async function getProducts() {
  const rows = await db
    .select({
      id: products.id,
      title: products.title,
      thumbnailUrl: products.thumbnailUrl,
      category: products.category,
      isPublished: products.isPublished,
      viewCount: products.viewCount,
      likeCount: products.likeCount,
      createdAt: products.createdAt,
      merchantName: merchants.name,
      merchantSlug: merchants.slug,
    })
    .from(products)
    .innerJoin(merchants, eq(products.merchantId, merchants.id))
    .orderBy(desc(products.createdAt));

  // Get variant price ranges per product
  const variantStats = await db
    .select({
      productId: variants.productId,
      minPrice: min(variants.priceInCents),
      maxPrice: max(variants.priceInCents),
      variantCount: count(variants.id),
    })
    .from(variants)
    .groupBy(variants.productId);

  const variantMap = new Map(variantStats.map((v) => [v.productId, v]));

  return rows.map((row) => ({
    ...row,
    variantStats: variantMap.get(row.id) ?? null,
  }));
}

function formatPrice(cents: number | null | undefined): string {
  if (!cents) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

export default async function AdminProductsPage() {
  const productList = await getProducts();

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Products</h1>
          <p className="text-slate-400 mt-1 text-sm">
            {productList.length} product{productList.length !== 1 ? "s" : ""}{" "}
            total
          </p>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Merchant</th>
                <th>Category</th>
                <th>Status</th>
                <th>Price Range</th>
                <th>Variants</th>
                <th>Views</th>
                <th>Likes</th>
              </tr>
            </thead>
            <tbody>
              {productList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-slate-500 py-16">
                    No products yet
                  </td>
                </tr>
              ) : (
                productList.map((product) => {
                  const minP = product.variantStats?.minPrice;
                  const maxP = product.variantStats?.maxPrice;
                  const priceRange =
                    minP && maxP && minP !== maxP
                      ? `${formatPrice(Number(minP))} – ${formatPrice(Number(maxP))}`
                      : minP
                      ? formatPrice(Number(minP))
                      : "—";

                  return (
                    <tr key={product.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <div className="relative w-10 h-10 rounded-lg overflow-hidden bg-slate-700 flex-shrink-0">
                            {product.thumbnailUrl ? (
                              <Image
                                src={product.thumbnailUrl}
                                alt={product.title}
                                fill
                                className="object-cover"
                                sizes="40px"
                              />
                            ) : (
                              <div className="flex items-center justify-center h-full">
                                <svg
                                  className="w-4 h-4 text-slate-500"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={1.5}
                                    d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                                  />
                                </svg>
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-white text-sm font-medium truncate max-w-[200px]">
                              {product.title}
                            </p>
                            <p className="text-slate-500 text-xs font-mono">
                              {product.id.slice(0, 8)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="text-slate-300 text-sm">
                          @{product.merchantSlug}
                        </span>
                      </td>
                      <td>
                        {product.category ? (
                          <span className="badge badge-neutral">
                            {product.category}
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            product.isPublished
                              ? "badge-success"
                              : "badge-neutral"
                          }`}
                        >
                          {product.isPublished ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="text-slate-300 text-sm">{priceRange}</td>
                      <td className="text-slate-400 text-sm text-center">
                        {product.variantStats?.variantCount ?? 0}
                      </td>
                      <td className="text-slate-400 text-sm">
                        {formatCount(product.viewCount)}
                      </td>
                      <td className="text-slate-400 text-sm">
                        {formatCount(product.likeCount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
