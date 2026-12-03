import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CommunityNotificationSummary {
  newPosts: number;
  newStories: number;
  newComments: number;
  newLikes: number;
  unreadDms: number;
}

const LAST_SEEN_PREFIX = "babybites_community_last_seen_v1_";
const SYNC_EVENT = "babybites:community_notifications_updated";

function getLastSeenIso(uid: string, fallbackCreatedAt?: string): string {
  const key = `${LAST_SEEN_PREFIX}${uid}`;
  try {
    const saved = localStorage.getItem(key);
    if (saved) return saved;
    const initial = fallbackCreatedAt || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    localStorage.setItem(key, initial);
    return initial;
  } catch {
    return new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  }
}

export function useCommunityNotifications() {
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [summary, setSummary] = useState<CommunityNotificationSummary>({
    newPosts: 0,
    newStories: 0,
    newComments: 0,
    newLikes: 0,
    unreadDms: 0,
  });

  const refresh = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        setUnreadCount(0);
        return;
      }

      const lastSeen = getLastSeenIso(user.id, user.created_at);
      const nowIso = new Date().toISOString();

      // Fetch user's own post IDs so we can count comments & likes on their posts
      const { data: myPosts } = await supabase
        .from("forum_posts")
        .select("id")
        .eq("user_id", user.id)
        .neq("title", "__SYSTEM_RECIPE_OVERRIDES__");

      const myPostIds = (myPosts || []).map((p: any) => p.id);

      const [postsRes, storiesRes, dmsRes, commentsRes, likesRes] = await Promise.all([
        supabase
          .from("forum_posts")
          .select("id", { count: "exact", head: true })
          .neq("user_id", user.id)
          .neq("title", "__SYSTEM_RECIPE_OVERRIDES__")
          .eq("status", "published")
          .gt("created_at", lastSeen),
        supabase
          .from("community_stories")
          .select("id", { count: "exact", head: true })
          .neq("user_id", user.id)
          .gt("expires_at", nowIso)
          .gt("created_at", lastSeen),
        supabase
          .from("community_direct_messages")
          .select("id", { count: "exact", head: true })
          .eq("recipient_id", user.id)
          .eq("is_read", false),
        myPostIds.length > 0
          ? supabase
              .from("post_comments")
              .select("id", { count: "exact", head: true })
              .in("post_id", myPostIds)
              .neq("user_id", user.id)
              .gt("created_at", lastSeen)
          : Promise.resolve({ count: 0 }),
        myPostIds.length > 0
          ? supabase
              .from("post_likes")
              .select("id", { count: "exact", head: true })
              .in("post_id", myPostIds)
              .neq("user_id", user.id)
              .gt("created_at", lastSeen)
          : Promise.resolve({ count: 0 }),
      ]);

      const nextSummary: CommunityNotificationSummary = {
        newPosts: postsRes.count || 0,
        newStories: storiesRes.count || 0,
        newComments: (commentsRes as any).count || 0,
        newLikes: (likesRes as any).count || 0,
        unreadDms: dmsRes.count || 0,
      };

      const total =
        nextSummary.newPosts +
        nextSummary.newStories +
        nextSummary.newComments +
        nextSummary.newLikes +
        nextSummary.unreadDms;

      setSummary(nextSummary);
      setUnreadCount(total);
    } catch (err) {
      console.warn("Community notifications check failed:", err);
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return;

      const key = `${LAST_SEEN_PREFIX}${user.id}`;
      localStorage.setItem(key, new Date().toISOString());

      // Keep unreadCount synced immediately across Header, BottomNavigation, and Community
      setSummary((prev) => ({
        newPosts: 0,
        newStories: 0,
        newComments: 0,
        newLikes: 0,
        unreadDms: prev.unreadDms,
      }));
      setUnreadCount((prevCount) => {
        void prevCount;
        return 0;
      });
      window.dispatchEvent(new CustomEvent(SYNC_EVENT));
      // Re-fetch so any truly unread DMs remain accurately counted if not opened yet
      setTimeout(() => {
        refresh();
      }, 250);
    } catch (err) {
      console.warn("Could not mark community notifications read:", err);
    }
  }, [refresh]);

  useEffect(() => {
    refresh();

    const handleSync = () => refresh();
    const handleFocus = () => refresh();

    window.addEventListener(SYNC_EVENT, handleSync);
    window.addEventListener("focus", handleFocus);

    const channel = supabase
      .channel("community_notifications_badge")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "forum_posts" }, () => refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_stories" }, () => refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "post_comments" }, () => refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "post_likes" }, () => refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "community_direct_messages" }, () => refresh())
      .subscribe();

    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync);
      window.removeEventListener("focus", handleFocus);
      supabase.removeChannel(channel);
    };
  }, [refresh]);

  return { unreadCount, summary, refresh, markAllAsRead };
}
