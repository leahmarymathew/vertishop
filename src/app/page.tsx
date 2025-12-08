import { db } from "@/lib/db";
import { videos, products, merchants, variants } from "@/db/schema";
import { eq, desc, and, isNotNull } from "drizzle-orm";
import VideoFeed from "@/components/feed/VideoFeed";

export const dynamic = "force-dynamic";

export type FeedVideo = {
  id: string;
  videoUrl: string;
  thumbnailUrl: string | null;
  title: string | null;
  duration: number | null;
  viewCount: number;
  likeCount: number;
  createdAt: Date;
  product: {
    id: string;
    title: string;
    description: string | null;
    tags: string[] | null;
    lowestPriceInCents: number;
    compareAtPriceInCents: number | null;
  } | null;
  merchant: {
    id: string;
    name: string;
    slug: string;
    avatarUrl: string | null;
  };
};

async function getInitialFeedVideos(): Promise<{
  videos: FeedVideo[];
  nextCursor: string | null;
}> {
  const limit = 10;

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
    .where(and(eq(videos.isActive, true)))
    .orderBy(desc(videos.sortOrder), desc(videos.createdAt))
    .limit(limit);

  // Fetch lowest variant prices for products that exist
  const productIds = rows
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
      .where(
        productIds.length === 1
          ? eq(variants.productId, productIds[0])
          : isNotNull(variants.productId)
      );

    for (const v of variantRows) {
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

  const feedVideos: FeedVideo[] = rows.map((row) => ({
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

  const nextCursor =
    feedVideos.length === limit
      ? feedVideos[feedVideos.length - 1].id
      : null;

  return { videos: feedVideos, nextCursor };
}

export default async function HomePage() {
  const { videos: initialVideos, nextCursor } = await getInitialFeedVideos();

  return (
    <main className="h-full">
      <VideoFeed initialVideos={initialVideos} initialNextCursor={nextCursor} />
    </main>
  );
}
