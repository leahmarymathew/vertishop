import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { videos, products, merchants, variants } from "@/db/schema";
import { eq, lt, desc, and, isNotNull } from "drizzle-orm";
import type { FeedVideo } from "@/app/page";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const cursor = searchParams.get("cursor");
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "10", 10), 50);

  try {
    const conditions = [eq(videos.isActive, true)];

    if (cursor) {
      // Use the cursor's createdAt for keyset pagination
      const cursorRow = await db
        .select({ createdAt: videos.createdAt, sortOrder: videos.sortOrder })
        .from(videos)
        .where(eq(videos.id, cursor))
        .limit(1);

      if (cursorRow.length > 0) {
        conditions.push(lt(videos.createdAt, cursorRow[0].createdAt));
      }
    }

    const rows = await db
      .select({
        videoId: videos.id,
        videoUrl: videos.videoUrl,
        thumbnailUrl: videos.thumbnailUrl,
        videoTitle: videos.title,
        duration: videos.duration,
        videoViewCount: videos.viewCount,
        videoLikeCount: videos.likeCount,
        videoCreatedAt: videos.createdAt,
        productId: products.id,
        productTitle: products.title,
        productDescription: products.description,
        productTags: products.tags,
        merchantId: merchants.id,
        merchantName: merchants.name,
        merchantSlug: merchants.slug,
        merchantAvatarUrl: merchants.avatarUrl,
      })
      .from(videos)
      .innerJoin(merchants, eq(videos.merchantId, merchants.id))
      .leftJoin(products, eq(videos.productId, products.id))
      .where(and(...conditions))
      .orderBy(desc(videos.sortOrder), desc(videos.createdAt))
      .limit(limit + 1); // Fetch one extra to determine hasMore

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;

    // Batch fetch variant prices for products in this page
    const productIds = pageRows
      .filter((r) => r.productId !== null)
      .map((r) => r.productId as string);

    const variantPrices: Record<
      string,
      { lowestPrice: number; compareAtPrice: number | null }
    > = {};

    if (productIds.length > 0) {
      const variantRows = await db
        .select({
          productId: variants.productId,
          priceInCents: variants.priceInCents,
          compareAtPriceInCents: variants.compareAtPriceInCents,
        })
        .from(variants)
        .where(isNotNull(variants.productId));

      for (const v of variantRows) {
        if (!productIds.includes(v.productId)) continue;
        if (!variantPrices[v.productId]) {
          variantPrices[v.productId] = {
            lowestPrice: v.priceInCents,
            compareAtPrice: v.compareAtPriceInCents ?? null,
          };
        } else if (v.priceInCents < variantPrices[v.productId].lowestPrice) {
          variantPrices[v.productId].lowestPrice = v.priceInCents;
        }
      }
    }

    const feedVideos: FeedVideo[] = pageRows.map((row) => ({
      id: row.videoId,
      videoUrl: row.videoUrl,
      thumbnailUrl: row.thumbnailUrl,
      title: row.videoTitle,
      duration: row.duration,
      viewCount: row.videoViewCount,
      likeCount: row.videoLikeCount,
      createdAt: row.videoCreatedAt,
      product:
        row.productId && row.productTitle
          ? {
              id: row.productId,
              title: row.productTitle,
              description: row.productDescription ?? null,
              tags: row.productTags ?? null,
              lowestPriceInCents:
                variantPrices[row.productId]?.lowestPrice ?? 0,
              compareAtPriceInCents:
                variantPrices[row.productId]?.compareAtPrice ?? null,
            }
          : null,
      merchant: {
        id: row.merchantId,
        name: row.merchantName,
        slug: row.merchantSlug,
        avatarUrl: row.merchantAvatarUrl,
      },
    }));

    const nextCursor = hasMore ? feedVideos[feedVideos.length - 1].id : null;

    return NextResponse.json(
      { videos: feedVideos, nextCursor, hasMore },
      {
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/feed] Error:", err);
    return NextResponse.json(
      { error: "Failed to load feed" },
      { status: 500 }
    );
  }
}
