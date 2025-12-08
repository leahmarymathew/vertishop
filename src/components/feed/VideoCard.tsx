"use client";

import { forwardRef, useState, useOptimistic, useTransition } from "react";
import Image from "next/image";
import VideoPlayer from "./VideoPlayer";
import ProductDrawer from "@/components/products/ProductDrawer";
import type { FeedVideo } from "@/app/page";

interface VideoCardProps {
  video: FeedVideo;
  isActive: boolean;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

async function toggleLike(videoId: string): Promise<void> {
  await fetch(`/api/feed/${videoId}/like`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
}

const VideoCard = forwardRef<HTMLDivElement, VideoCardProps>(
  ({ video, isActive }, ref) => {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [hasLiked, setHasLiked] = useState(false);
    const [isPending, startTransition] = useTransition();

    const [optimisticLikeCount, updateLikeCount] = useOptimistic(
      video.likeCount,
      (state: number, delta: number) => state + delta
    );

    function handleLike() {
      if (isPending) return;
      const delta = hasLiked ? -1 : 1;
      startTransition(async () => {
        updateLikeCount(delta);
        setHasLiked((prev) => !prev);
        await toggleLike(video.id);
      });
    }

    async function handleShare() {
      const shareData: ShareData = {
        title: video.product?.title ?? video.title ?? "Check this out",
        text: video.product?.description ?? "Found this on VertiShop!",
        url: `${window.location.origin}/?v=${video.id}`,
      };

      if (navigator.share) {
        try {
          await navigator.share(shareData);
        } catch {
          // User dismissed share sheet — not an error
        }
      } else {
        await navigator.clipboard.writeText(shareData.url ?? window.location.href);
      }
    }

    return (
      <>
        <div ref={ref} className="feed-card">
          {/* Video */}
          <VideoPlayer
            videoUrl={video.videoUrl}
            thumbnailUrl={video.thumbnailUrl}
            isActive={isActive}
          />

          {/* Gradient overlay */}
          <div className="feed-overlay" aria-hidden="true" />

          {/* Bottom content area */}
          <div className="absolute bottom-0 left-0 right-0 px-4 pb-6 pt-16 z-10">
            {/* Merchant info */}
            <div className="flex items-center gap-2 mb-3">
              <div className="relative w-9 h-9 rounded-full overflow-hidden bg-slate-700 ring-2 ring-white/20 flex-shrink-0">
                {video.merchant.avatarUrl ? (
                  <Image
                    src={video.merchant.avatarUrl}
                    alt={video.merchant.name}
                    fill
                    className="object-cover"
                    sizes="36px"
                  />
                ) : (
                  <span className="flex items-center justify-center h-full text-sm font-bold text-slate-300">
                    {video.merchant.name.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="font-semibold text-sm text-white drop-shadow">
                @{video.merchant.slug}
              </span>
            </div>

            {/* Product title */}
            {video.product && (
              <p className="text-white font-medium text-base leading-snug mb-3 drop-shadow line-clamp-2">
                {video.product.title}
              </p>
            )}

            {/* Tags */}
            {video.product?.tags && video.product.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {video.product.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="text-xs text-slate-300 bg-white/10 backdrop-blur-sm rounded-full px-2.5 py-0.5"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Price + Shop button */}
            {video.product && (
              <div className="flex items-center gap-3">
                <div className="price-badge">
                  {formatPrice(video.product.lowestPriceInCents)}
                  {video.product.compareAtPriceInCents && (
                    <span className="text-violet-300 line-through font-normal text-xs">
                      {formatPrice(video.product.compareAtPriceInCents)}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setDrawerOpen(true)}
                  className="flex-1 bg-white text-slate-900 font-semibold text-sm py-2 px-4 rounded-full active:scale-95 transition-transform"
                >
                  Shop Now
                </button>
              </div>
            )}
          </div>

          {/* Right-side action buttons */}
          <div className="absolute right-3 bottom-24 z-10 flex flex-col items-center gap-5">
            {/* Like button */}
            <button
              onClick={handleLike}
              className={`flex flex-col items-center gap-1 ${isPending ? "opacity-70" : ""}`}
              aria-label={hasLiked ? "Unlike" : "Like"}
            >
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  hasLiked
                    ? "bg-red-500 like-btn-active"
                    : "bg-black/30 backdrop-blur-sm"
                }`}
              >
                <svg
                  className="w-5 h-5"
                  fill={hasLiked ? "white" : "none"}
                  viewBox="0 0 24 24"
                  stroke="white"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
                  />
                </svg>
              </div>
              <span className="text-white text-xs font-medium drop-shadow">
                {formatCount(optimisticLikeCount)}
              </span>
            </button>

            {/* View count */}
            <div className="flex flex-col items-center gap-1">
              <div className="w-11 h-11 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                  />
                </svg>
              </div>
              <span className="text-white text-xs font-medium drop-shadow">
                {formatCount(video.viewCount)}
              </span>
            </div>

            {/* Share button */}
            <button
              onClick={handleShare}
              className="flex flex-col items-center gap-1"
              aria-label="Share"
            >
              <div className="w-11 h-11 rounded-full bg-black/30 backdrop-blur-sm flex items-center justify-center">
                <svg
                  className="w-5 h-5 text-white"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
                  />
                </svg>
              </div>
              <span className="text-white text-xs font-medium drop-shadow">
                Share
              </span>
            </button>
          </div>
        </div>

        {/* Product drawer */}
        {drawerOpen && video.product && (
          <ProductDrawer
            productId={video.product.id}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </>
    );
  }
);

VideoCard.displayName = "VideoCard";

export default VideoCard;
