import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CommunityNotificationSummary {
  newPosts: number;
  newStories: number;
  newComments: number;
  newLikes: number;
  unreadDms: number;
}

const LAST_SEEN_PREFIX = "babybites_community_last_seen_v2_";
const SYNC_EVENT = "babybites:community_notifications_updated";

// Module-level timestamp map so multiple hook instances share the newest seen timestamp immediately
const moduleLastSeenMap: Record<string, string> = {};

function maxIso(a?: string | null, b?: string | null): string | null {
  if (!a) return b || null;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

async function resolveLastSeenIso(uid: string, cloudSeen?: string | null): Promise<string> {
  const key = `${LAST_SEEN_PREFIX}${uid}`;
  let localVal: string | null = null;
  try {
    localVal = localStorage.getItem(key);
  } catch {
    localVal = null;
  }

  const latest = maxIso(maxIso(moduleLastSeenMap[uid], localVal), cloudSeen);
  if (latest) {
    moduleLastSeenMap[uid] = latest;
    try {
      localStorage.setItem(key, latest);
    } catch {}
    return latest;
  }

  // First time tracking for this user: start from NOW so historical posts she already saw do NOT show as unread!
  const nowIso = new Date().toISOString();
  moduleLastSeenMap[uid] = nowIso;
  try {
    localStorage.setItem(key, nowIso);
  } catch {}
  // Persist to user_metadata silently so cross-device logins share this baseline
  try {
    await supabase.auth.updateUser({
      data: { community_last_seen_at: nowIso },
    });
  } catch {}
  return nowIso;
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

      // If the user is currently looking at the Community page, interactions are already being seen in real time
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/community")) {
        const nowIso = new Date().toISOString();
        moduleLastSeenMap[user.id] = nowIso;
        try {
          localStorage.setItem(`${LAST_SEEN_PREFIX}${user.id}`, nowIso);
        } catch {}
        setUnreadCount(0);
        setSummary({
          newPosts: 0,
          newStories: 0,
          newComments: 0,
          newLikes: 0,
          unreadDms: 0,
        });
        return;
      }

      const cloudSeen = (user.user_metadata?.community_last_seen_at as string | undefined) || null;
      const lastSeen = await resolveLastSeenIso(user.id, cloudSeen);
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

      const nowIso = new Date().toISOString();
      moduleLastSeenMap[user.id] = nowIso;
      try {
        localStorage.setItem(`${LAST_SEEN_PREFIX}${user.id}`, nowIso);
      } catch {}

      setSummary({
        newPosts: 0,
        newStories: 0,
        newComments: 0,
        newLikes: 0,
        unreadDms: 0,
      });
      setUnreadCount(0);
      window.dispatchEvent(new CustomEvent(SYNC_EVENT));

      // Persist cross-device in user_metadata
      await supabase.auth.updateUser({
        data: { community_last_seen_at: nowIso },
      });
    } catch (err) {
      console.warn("Could not mark community notifications read:", err);
    }
  }, []);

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
