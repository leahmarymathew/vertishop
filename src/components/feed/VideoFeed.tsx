"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import VideoCard from "./VideoCard";
import type { FeedVideo } from "@/app/page";
import { createClient } from "@/lib/supabase/client";

interface VideoFeedProps {
  initialVideos: FeedVideo[];
  initialNextCursor: string | null;
}

export default function VideoFeed({
  initialVideos,
  initialNextCursor,
}: VideoFeedProps) {
  const [videos, setVideos] = useState<FeedVideo[]>(initialVideos);
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialNextCursor
  );
  const [isLoading, setIsLoading] = useState(false);
  const [hasMore, setHasMore] = useState(initialNextCursor !== null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [newVideoCount, setNewVideoCount] = useState(0);
  const [isOffline, setIsOffline] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const loadTriggerRef = useRef<HTMLDivElement>(null);
  const realtimeChannelRef = useRef<ReturnType<
    ReturnType<typeof createClient>["channel"]
  > | null>(null);

  // IntersectionObserver to track which card is in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = cardRefs.current.findIndex(
              (ref) => ref === entry.target
            );
            if (index !== -1) {
              setActiveIndex(index);
            }
          }
        }
      },
      {
        root: containerRef.current,
        threshold: 0.6,
      }
    );

    const currentRefs = cardRefs.current.filter(Boolean);
    currentRefs.forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => {
      currentRefs.forEach((ref) => {
        if (ref) observer.unobserve(ref);
      });
    };
  }, [videos.length]);

  // IntersectionObserver for infinite scroll trigger
  const fetchNextPage = useCallback(async () => {
    if (isLoading || !hasMore || !nextCursor) return;

    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/feed?cursor=${nextCursor}&limit=10`
      );

      if (!res.ok) throw new Error(`Feed fetch failed: ${res.status}`);

      const data = (await res.json()) as {
        videos: FeedVideo[];
        nextCursor: string | null;
        hasMore: boolean;
      };

      setVideos((prev) => [...prev, ...data.videos]);
      setNextCursor(data.nextCursor);
      setHasMore(data.hasMore);
    } catch (err) {
      console.error("[VideoFeed] Failed to load next page:", err);
    } finally {
      setIsLoading(false);
    }
  }, [isLoading, hasMore, nextCursor]);

  useEffect(() => {
    const trigger = loadTriggerRef.current;
    if (!trigger) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(trigger);
    return () => observer.disconnect();
  }, [fetchNextPage]);

  // Supabase real-time subscription for new videos
  useEffect(() => {
    const supabase = createClient();
    let reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null;

    function subscribe() {
      const channel = supabase
        .channel("public:videos")
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "videos",
            filter: "is_active=eq.true",
          },
          () => {
            setNewVideoCount((n) => n + 1);
          }
        )
        .subscribe((status, err) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.warn("[VideoFeed] Realtime channel error, reconnecting:", err);
            channel.unsubscribe();
            reconnectTimeoutId = setTimeout(subscribe, 5000);
          }
        });

      realtimeChannelRef.current = channel;
    }

    // Reconnect when network comes back online (handles mobile network changes)
    function handleOnline() {
      if (
        realtimeChannelRef.current?.state === "closed" ||
        realtimeChannelRef.current?.state === "errored"
      ) {
        console.log("[VideoFeed] Network restored, reconnecting realtime");
        realtimeChannelRef.current?.unsubscribe();
        subscribe();
      }
    }

    function handleOffline() {
      setIsOffline(true);
    }

    function handleOnlineState() {
      setIsOffline(false);
    }

    subscribe();
    window.addEventListener("online", handleOnline);
    window.addEventListener("online", handleOnlineState);
    window.addEventListener("offline", handleOffline);
    // Set initial offline state
    setIsOffline(!navigator.onLine);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("online", handleOnlineState);
      window.removeEventListener("offline", handleOffline);
      if (reconnectTimeoutId) clearTimeout(reconnectTimeoutId);
      realtimeChannelRef.current?.unsubscribe();
    };
  }, []);

  function handleNewVideoDismiss() {
    setNewVideoCount(0);
    // Scroll back to top to see new videos
    containerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="relative h-full">
      {/* Offline indicator */}
      {isOffline && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-slate-800 text-slate-300 text-xs font-medium px-3 py-1.5 rounded-full border border-slate-700">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-500 animate-progress-pulse" />
          Offline — feed paused
        </div>
      )}

      {/* New videos toast */}
      {!isOffline && newVideoCount > 0 && (
        <button
          onClick={handleNewVideoDismiss}
          className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 bg-brand-600 text-white text-sm font-medium px-4 py-2 rounded-full shadow-lg animate-fade-in"
        >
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
              d="M5 10l7-7m0 0l7 7m-7-7v18"
            />
          </svg>
          {newVideoCount} new video{newVideoCount > 1 ? "s" : ""}
        </button>
      )}

      {/* Feed container with snap scrolling */}
      <div ref={containerRef} className="feed-container">
        {videos.map((video, index) => (
          <VideoCard
            key={video.id}
            ref={(el) => {
              cardRefs.current[index] = el;
            }}
            video={video}
            isActive={index === activeIndex}
          />
        ))}

        {/* Infinite scroll trigger element */}
        {hasMore && (
          <div ref={loadTriggerRef} className="feed-card flex items-center justify-center">
            {isLoading ? (
              <div className="flex flex-col items-center gap-3 text-slate-400">
                <div className="w-8 h-8 border-2 border-slate-600 border-t-brand-500 rounded-full animate-spin" />
                <span className="text-sm">Loading more</span>
              </div>
            ) : null}
          </div>
        )}

        {!hasMore && videos.length > 0 && (
          <div className="feed-card flex items-center justify-center">
            <div className="text-center text-slate-500">
              <p className="text-lg font-medium">You&apos;re all caught up</p>
              <p className="text-sm mt-1">Check back later for new videos</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
