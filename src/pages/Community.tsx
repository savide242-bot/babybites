import React, { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { 
  Heart, MessageCircle, Share2, Bookmark, Plus, 
  Sparkles, Send, Bell, Loader2, Check, User,
  Camera, Image as ImageIcon, Video, X, Smile, UserPlus, UserCheck, 
  MoreHorizontal, Flag, Film, Baby, ShieldCheck, Hash, Tag,
  CheckCircle2, Volume2, VolumeX, Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BADGES } from "@/hooks/useGamification";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import CommunityStories, { StoryItem } from "@/components/community/CommunityStories";
import MotherProfileModal, { MotherProfileData } from "@/components/community/MotherProfileModal";
import DirectMessagesModal from "@/components/community/DirectMessagesModal";
import CreateStoryModal from "@/components/community/CreateStoryModal";
import CreatePostModal from "@/components/community/CreatePostModal";
import ReportPostModal from "@/components/community/ReportPostModal";
import PostCarousel from "@/components/community/PostCarousel";
import CommentsDrawer, { DrawerCommentItem } from "@/components/community/CommentsDrawer";
import MentionInput from "@/components/community/MentionInput";
import {
  CommunityMember,
  extractMentionsFromText,
  notifyCommunityActivity,
  renderTextWithMentions,
} from "@/services/communityNotifyService";
import { useFeatureRelease } from "@/hooks/useFeatureRelease";
import { 
  getDeletedPostIds, 
  deletePostGlobally 
} from "@/services/communityService";
import { useCommunityNotifications } from "@/hooks/useCommunityNotifications";

export interface Post {
  id: string;
  user_id: string;
  title: string;
  content: string;
  image_urls?: string[] | null;
  media_type?: "image" | "video";
  video_url?: string;
  video_thumbnail?: string;
  hashtags?: string[];
  likes_count: number;
  comments_count: number;
  created_at: string;
  author_name: string;
  author_baby: string;
  author_avatar?: string;
  user_has_liked?: boolean;
  age_tag?: string;
  location?: string;
  audio_track?: string;
  status?: "published" | "under_review" | "hidden" | "banned";
}

export interface CommentItem {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_baby?: string;
  content: string;
  created_at: string;
}

const ADMIN_EMAILS = [
  "octaviomoiane2007@gmail.com",
  "savide242@gmail.com",
  "admin@babybites.app",
  "superadmin@babybites.app",
  "dona@babybites.app",
  "pediatra@babybites.app",
  "nutri@babybites.app",
];

// Helper to render authentic initials badge or real user photo, completely blocking any internet/Unsplash images
export const renderAuthorAvatar = (name: string, avatarUrl?: string, className = "w-full h-full") => {
  const isFakeInternet = !avatarUrl || avatarUrl.includes("unsplash.com") || avatarUrl.includes("images.unsplash");
  if (!isFakeInternet && avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${className} rounded-full object-cover`}
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />
    );
  }
  const cleanName = (name || "Mom")
    .replace(/^(Mom of|You \(Mom\)|You)\s*/i, "")
    .trim() || name || "M";
  const initials = cleanName
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || "")
    .join("");

  return (
    <div className={`${className} rounded-full bg-gradient-to-tr from-[#1E5E3A] to-[#34A853] text-white font-extrabold flex items-center justify-center select-none shadow-xs border border-white dark:border-stone-900`}>
      <span className="text-[11px] font-bold tracking-tight">{initials || "M"}</span>
    </div>
  );
};

// No mock posts by default - clean real community feed
const SAMPLE_COMMUNITY_POSTS: Post[] = [];

const COMMENTS_STORAGE_KEY = "babybites_community_comments_v3";
const FOLLOWS_STORAGE_KEY = "babybites_followed_moms_v4";
const FOLLOWERS_COUNT_STORAGE_KEY = "babybites_author_followers_v2";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const INITIAL_AUTHOR_FOLLOWERS: Record<string, number> = {
  "Emily Harter": 524,
};

export const Community: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isStagingEnabled } = useFeatureRelease();
  const { unreadCount: communityUnread, summary: notificationSummary, markAllAsRead } = useCommunityNotifications();
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string>("guest");
  const [currentUserName, setCurrentUserName] = useState<string>(() => {
    try {
      return localStorage.getItem("babybites_mother_name") || "You (Mom)";
    } catch {
      return "You (Mom)";
    }
  });
  const [currentUserBaby, setCurrentUserBaby] = useState<string>(() => {
    try {
      const baby = localStorage.getItem("babybites_baby_name");
      return baby ? `Mom of ${baby}` : "Mom of Baby";
    } catch {
      return "Mom of Baby";
    }
  });
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string>(() => {
    try {
      const av = localStorage.getItem("babybites_mother_avatar") || "";
      return av.includes("unsplash.com") ? "" : av;
    } catch {
      return "";
    }
  });
  const [isAdminUser, setIsAdminUser] = useState(false);

  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);

  // New Post Modal (Instagram Style Flow: Image 3 & 4)
  const [isNewPostOpen, setIsNewPostOpen] = useState(false);
  const [initialPostMode, setInitialPostMode] = useState<"text" | "media">("text");

  // Story Creation Modal (Image 1 & 2)
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [customStories, setCustomStories] = useState<StoryItem[]>([]);

  // Report Modal (Requirement 2)
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [postToReport, setPostToReport] = useState<Post | null>(null);

  // Interactions state
  const [heartPops, setHeartPops] = useState<Record<string, boolean>>({});
  const [mutedVideos, setMutedVideos] = useState<Record<string, boolean>>({});
  const [expandedCaptions, setExpandedCaptions] = useState<Record<string, boolean>>({});
  const [savedPosts, setSavedPosts] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem("babygram_saved_posts_v1");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Modals state
  const [isDMOpen, setIsDMOpen] = useState(false);
  const [targetDMMom, setTargetDMMom] = useState<MotherProfileData | null>(null);
  const [profileModalState, setProfileModalState] = useState<{
    open: boolean;
    profile: MotherProfileData | null;
  }>({ open: false, profile: null });

  // Follow system (real Supabase community_follows backed, starting at 0 for every real mother)
  const [followedMoms, setFollowedMoms] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(FOLLOWS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [authorFollowers, setAuthorFollowers] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(FOLLOWERS_COUNT_STORAGE_KEY);
      if (saved) return { ...INITIAL_AUTHOR_FOLLOWERS, ...JSON.parse(saved) };
    } catch {}
    return { ...INITIAL_AUTHOR_FOLLOWERS };
  });

  // Comments state
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommentItem[]>>(() => {
    try {
      const saved = localStorage.getItem(COMMENTS_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [replyInputByPost, setReplyInputByPost] = useState<Record<string, string>>({});
  const [explicitTagsByPost, setExplicitTagsByPost] = useState<Record<string, Array<{ id: string; name: string }>>>({});
  const [submittingComment, setSubmittingComment] = useState<Record<string, boolean>>({});
  const [communityMembers, setCommunityMembers] = useState<CommunityMember[]>([]);
  const [activeCommentsPost, setActiveCommentsPost] = useState<Post | null>(null);

  // Initialize Auth & Feed
  useEffect(() => {
    let resolvedUser = {
      id: currentUserId,
      name: currentUserName,
      baby: currentUserBaby,
      avatar: currentUserAvatar,
    };

    const initAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const email = session?.user?.email?.toLowerCase() || "";
        const uid = session?.user?.id || "guest";
        setCurrentUserEmail(email);
        setCurrentUserId(uid);
        resolvedUser.id = uid;
        const adminCheck = ADMIN_EMAILS.includes(email);
        setIsAdminUser(adminCheck);

        if (session?.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("mother_name, baby_name, full_name, avatar_url")
            .eq("id", session.user.id)
            .maybeSingle();

          if (profile?.mother_name || profile?.full_name) {
            const nameVal = profile.mother_name || profile.full_name;
            setCurrentUserName(nameVal);
            resolvedUser.name = nameVal;
          }
          if (profile?.baby_name) {
            const babyVal = `Mom of ${profile.baby_name}`;
            setCurrentUserBaby(babyVal);
            resolvedUser.baby = babyVal;
          }
          if (profile?.avatar_url && !profile.avatar_url.includes("unsplash.com")) {
            setCurrentUserAvatar(profile.avatar_url);
            resolvedUser.avatar = profile.avatar_url;
          }
        }

        // Fetch Supabase posts with resolved user info & real follow counts
        await Promise.all([
          fetchSupabasePosts(resolvedUser),
          fetchFollowsState(uid),
        ]);

        // Clear non-DM community notification counters once the user visits the feed
        await markAllAsRead();
      } catch (err) {
        console.error("Auth init error:", err);
        setIsLoadingFeed(false);
      }
    };
    initAuth();

    // Real-time subscription so new posts & follow updates sync for all users
    const channel = supabase
      .channel("community_forum_posts_sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "forum_posts" },
        () => {
          fetchSupabasePosts(resolvedUser);
          markAllAsRead();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "community_follows" },
        () => {
          if (resolvedUser.id && resolvedUser.id !== "guest") {
            fetchFollowsState(resolvedUser.id);
          }
        }
      )
      .subscribe();

    // Listen to real-time global deletion events
    const onPostDeleted = (e: any) => {
      const deletedId = e.detail?.postId;
      if (deletedId) {
        setPosts((prev) => prev.filter((p) => p.id !== deletedId));
      }
    };
    window.addEventListener("babygram:post_deleted", onPostDeleted);
    return () => {
      window.removeEventListener("babygram:post_deleted", onPostDeleted);
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(COMMENTS_STORAGE_KEY, JSON.stringify(commentsByPost));
    } catch (e) {
      console.error(e);
    }
  }, [commentsByPost]);

  useEffect(() => {
    try {
      localStorage.setItem(FOLLOWS_STORAGE_KEY, JSON.stringify(followedMoms));
    } catch (e) {
      console.error(e);
    }
  }, [followedMoms]);

  const fetchSupabasePosts = async (userOverride?: { id: string; name: string; baby: string; avatar: string }) => {
    const activeUserId = userOverride?.id || currentUserId;
    const activeUserName = userOverride?.name || currentUserName;
    const activeUserBaby = userOverride?.baby || currentUserBaby;
    const activeUserAvatar = userOverride?.avatar || currentUserAvatar;

    setIsLoadingFeed(true);
    try {
      const deletedIds = getDeletedPostIds();

      const { data, error } = await supabase
        .from("forum_posts")
        .select("*")
        .neq("title", "__SYSTEM_RECIPE_OVERRIDES__")
        .order("created_at", { ascending: false })
        .limit(60);

      if (error) {
        console.error("Error fetching forum_posts:", error);
      }

      // Fetch all active community member profiles for posts, commenters, and @mention autocomplete
      let profilesMap: Record<string, any> = {};
      try {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, mother_name, full_name, baby_name, avatar_url, is_banned");
        if (profs) {
          const membersList: CommunityMember[] = [];
          profs.forEach((pr: any) => {
            profilesMap[pr.id] = pr;
            const resolvedName = (pr.mother_name || pr.full_name || "").trim();
            if (!pr.is_banned && resolvedName && resolvedName.toLowerCase() !== "loving mom") {
              membersList.push({
                id: pr.id,
                name: resolvedName,
                baby: pr.baby_name ? `Mom of ${pr.baby_name}` : undefined,
                avatar: pr.avatar_url || "",
              });
            }
          });
          setCommunityMembers(membersList);
        }
      } catch (profErr) {
        console.warn("Profiles fetch notice:", profErr);
      }

      // Fetch user's liked posts to accurately display liked status
      const userLikesSet = new Set<string>();
      const postIds = (!error && data) ? data.map((p: any) => p.id) : [];
      if (activeUserId && activeUserId !== "guest" && postIds.length > 0) {
        try {
          const { data: likesData } = await supabase
            .from("post_likes")
            .select("post_id")
            .eq("user_id", activeUserId)
            .in("post_id", postIds);
          if (likesData) {
            likesData.forEach((l: any) => userLikesSet.add(l.post_id));
          }
        } catch (likesErr) {
          console.warn("Post likes fetch notice:", likesErr);
        }
      }

      // Fetch real-time comments from database for visible posts
      if (postIds.length > 0) {
        try {
          const { data: dbComments } = await supabase
            .from("post_comments")
            .select("id, post_id, user_id, content, created_at")
            .in("post_id", postIds)
            .order("created_at", { ascending: true });

          if (dbComments && dbComments.length > 0) {
            const grouped: Record<string, CommentItem[]> = {};
            dbComments.forEach((c: any) => {
              const prof = profilesMap[c.user_id];
              const authorName = prof?.mother_name || prof?.full_name || (c.user_id === activeUserId ? activeUserName : "Community Mom");
              const authorBaby = prof?.baby_name ? `Mom of ${prof.baby_name}` : undefined;
              if (!grouped[c.post_id]) grouped[c.post_id] = [];
              grouped[c.post_id].push({
                id: c.id,
                post_id: c.post_id,
                user_id: c.user_id,
                author_name: authorName,
                author_baby: authorBaby,
                content: c.content,
                created_at: c.created_at,
              });
            });
            setCommentsByPost((prev) => ({ ...prev, ...grouped }));
          }
        } catch (commsErr) {
          console.warn("Comments fetch notice:", commsErr);
        }
      }

      const mappedSupabase: Post[] = (!error && data) ? data.map((p: any) => {
        const isMine = Boolean(activeUserId && activeUserId !== "guest" && p.user_id === activeUserId);
        const prof = profilesMap[p.user_id];

        let authorName = isMine
          ? (prof?.mother_name || prof?.full_name || activeUserName)
          : (prof?.mother_name || prof?.full_name || "Loving Mom");
        let authorBaby = isMine
          ? (prof?.baby_name ? `Mom of ${prof.baby_name}` : activeUserBaby)
          : (prof?.baby_name ? `Mom of ${prof.baby_name}` : "Mom of Baby");
        let authorAvatar = isMine
          ? (prof?.avatar_url || activeUserAvatar)
          : (prof?.avatar_url || "");

        // Purge any internet unsplash urls
        if (authorAvatar.includes("unsplash.com")) authorAvatar = "";

        return {
          id: p.id,
          user_id: p.user_id,
          title: p.title,
          content: p.content,
          image_urls: p.image_urls || (p.video_url ? [p.video_url] : []),
          media_type: p.media_type || (p.video_url ? "video" : "image"),
          video_url: p.video_url,
          video_thumbnail: p.video_thumbnail,
          likes_count: p.likes_count || 0,
          comments_count: p.comments_count || 0,
          created_at: p.created_at,
          author_name: authorName,
          author_baby: authorBaby,
          author_avatar: authorAvatar,
          user_has_liked: userLikesSet.has(p.id),
          age_tag: p.age_tag || "6-8 Months",
        };
      }) : [];

      const deduplicated = Array.from(new Map(mappedSupabase.map((p) => [p.id, p])).values())
        .filter((p) => !deletedIds.includes(p.id))
        .map((p) => ({
          ...p,
          author_avatar: (p.author_avatar && !p.author_avatar.includes("unsplash.com")) ? p.author_avatar : "",
        }));

      setPosts(deduplicated);
    } catch (err) {
      console.log("Feed fetch error:", err);
    } finally {
      setIsLoadingFeed(false);
    }
  };

  const handleLike = async (id: string) => {
    let nextLiked = false;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          nextLiked = !p.user_has_liked;
          return {
            ...p,
            user_has_liked: nextLiked,
            likes_count: Math.max(0, p.likes_count + (nextLiked ? 1 : -1)),
          };
        }
        return p;
      })
    );

    // Persist to Supabase post_likes
    if (currentUserId && currentUserId !== "guest" && !id.startsWith("sample-")) {
      try {
        if (nextLiked) {
          await supabase.from("post_likes").upsert({ post_id: id, user_id: currentUserId }, { onConflict: "post_id,user_id" });
        } else {
          await supabase.from("post_likes").delete().eq("post_id", id).eq("user_id", currentUserId);
        }
      } catch (err) {
        console.warn("Could not sync like to server:", err);
      }
    }
  };

  const handleDoubleTapPhoto = async (id: string) => {
    let wasAlreadyLiked = false;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          wasAlreadyLiked = !!p.user_has_liked;
          if (!wasAlreadyLiked) {
            return {
              ...p,
              user_has_liked: true,
              likes_count: p.likes_count + 1,
            };
          }
        }
        return p;
      })
    );

    setHeartPops((prev) => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setHeartPops((prev) => ({ ...prev, [id]: false }));
    }, 900);

    if (!wasAlreadyLiked && currentUserId && currentUserId !== "guest" && !id.startsWith("sample-")) {
      try {
        await supabase.from("post_likes").upsert({ post_id: id, user_id: currentUserId }, { onConflict: "post_id,user_id" });
      } catch (err) {
        console.warn("Could not sync double tap like to server:", err);
      }
    }
  };

  const getFollowKey = (targetUserId?: string, authorName?: string): string => {
    if (targetUserId && UUID_REGEX.test(targetUserId)) return targetUserId;
    return authorName || "";
  };

  const getFollowersCount = (targetUserId?: string, authorName?: string): number => {
    if (targetUserId && UUID_REGEX.test(targetUserId) && authorFollowers[targetUserId] !== undefined) {
      return authorFollowers[targetUserId];
    }
    if (authorName && authorFollowers[authorName] !== undefined) {
      return authorFollowers[authorName];
    }
    return authorName?.toLowerCase().includes("emily") ? 524 : 0;
  };

  const fetchFollowsState = async (uid: string) => {
    try {
      const { data: rows, error } = await supabase
        .from("community_follows")
        .select("follower_id, following_id");

      if (error || !rows) return;

      const countsByUser: Record<string, number> = { ...INITIAL_AUTHOR_FOLLOWERS };
      const myFollows: Record<string, boolean> = {};

      rows.forEach((row: any) => {
        if (row.following_id) {
          countsByUser[row.following_id] = (countsByUser[row.following_id] || 0) + 1;
          if (uid && uid !== "guest" && row.follower_id === uid) {
            myFollows[row.following_id] = true;
          }
        }
      });

      setFollowedMoms(myFollows);
      setAuthorFollowers(countsByUser);
      try {
        localStorage.setItem(FOLLOWS_STORAGE_KEY, JSON.stringify(myFollows));
        localStorage.setItem(FOLLOWERS_COUNT_STORAGE_KEY, JSON.stringify(countsByUser));
      } catch {}
    } catch (err) {
      console.warn("Could not fetch community follows:", err);
    }
  };

  const handleToggleFollow = async (targetUserId: string | undefined, authorName: string) => {
    const followKey = getFollowKey(targetUserId, authorName);
    if (!followKey) return;

    // Never allow following yourself
    if (currentUserId && currentUserId !== "guest" && targetUserId === currentUserId) {
      return;
    }

    const isCurrentlyFollowing = !!followedMoms[followKey];
    const nextState = !isCurrentlyFollowing;
    const currentCount = getFollowersCount(targetUserId, authorName);
    const nextCount = nextState ? currentCount + 1 : Math.max(0, currentCount - 1);

    // Clean, non-nested top-level React state updates (safe under StrictMode)
    const updatedFollows = { ...followedMoms, [followKey]: nextState };
    const updatedCounts = { ...authorFollowers, [followKey]: nextCount };

    setFollowedMoms(updatedFollows);
    setAuthorFollowers(updatedCounts);

    try {
      localStorage.setItem(FOLLOWS_STORAGE_KEY, JSON.stringify(updatedFollows));
      localStorage.setItem(FOLLOWERS_COUNT_STORAGE_KEY, JSON.stringify(updatedCounts));
    } catch {}

    // Keep profile modal in sync live if open
    setProfileModalState((modalPrev) => {
      if (!modalPrev.open || !modalPrev.profile) return modalPrev;
      const isTarget =
        (targetUserId && modalPrev.profile.id === targetUserId) ||
        modalPrev.profile.name === authorName;
      if (!isTarget) return modalPrev;
      return {
        ...modalPrev,
        profile: {
          ...modalPrev.profile,
          isFollowing: nextState,
          followersCount: nextCount,
        },
      };
    });

    if (nextState) {
      toast.success(`You are now following ${authorName || "this mom"}! 🌸`);
    } else {
      toast.info(`Unfollowed ${authorName || "this mom"}`);
    }

    // Persist in Supabase community_follows when target has a real user UUID
    if (currentUserId && currentUserId !== "guest" && targetUserId && UUID_REGEX.test(targetUserId)) {
      try {
        if (nextState) {
          const { error } = await supabase
            .from("community_follows")
            .upsert(
              { follower_id: currentUserId, following_id: targetUserId },
              { onConflict: "follower_id,following_id" }
            );
          if (error) console.warn("Follow insert error:", error);
        } else {
          const { error } = await supabase
            .from("community_follows")
            .delete()
            .eq("follower_id", currentUserId)
            .eq("following_id", targetUserId);
          if (error) console.warn("Unfollow delete error:", error);
        }
        await fetchFollowsState(currentUserId);
      } catch (err) {
        console.warn("Community follow sync error:", err);
      }
    }
  };

  const handleToggleSave = (postId: string) => {
    setSavedPosts((prev) => {
      const updated = { ...prev, [postId]: !prev[postId] };
      try {
        localStorage.setItem("babygram_saved_posts_v1", JSON.stringify(updated));
      } catch {}
      if (updated[postId]) {
        toast.success("Post saved to your BabyGram collection! 🔖");
      } else {
        toast.info("Removed from saved collection");
      }
      return updated;
    });
  };

  const toggleVideoMute = (postId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setMutedVideos((prev) => ({ ...prev, [postId]: !prev[postId] }));
  };

  const handleSharePost = (post: Post) => {
    const shareText = `Check out this weaning milestone from ${post.author_name} on BabyGram: "${post.title}"`;
    if (navigator.share) {
      navigator.share({
        title: post.title,
        text: shareText,
        url: window.location.href,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      toast.success("Post link copied to clipboard!");
    }
  };

  // Requirement 2: Open Report Modal
  const handleReportPost = (post: Post) => {
    setPostToReport(post);
    setIsReportOpen(true);
  };

  // Requirement 1: Delete Post Globally
  const handleDeletePost = async (postId: string) => {
    try {
      await deletePostGlobally(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      toast.success("Post deleted permanently from the Community! 🗑️");
    } catch (e) {
      console.error(e);
      toast.error("Could not delete post.");
    }
  };

  // Open post & comments automatically if opened from a notification link (?post=ID)
  useEffect(() => {
    const targetPostId = searchParams.get("post");
    if (!targetPostId || posts.length === 0) return;
    const found = posts.find((p) => p.id === targetPostId);
    if (found) {
      setActiveCommentsPost(found);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("post");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, posts]);

  const toggleComments = async (postId: string) => {
    if (isStagingEnabled) {
      const target = posts.find((p) => p.id === postId) || null;
      if (target) {
        setActiveCommentsPost(target);
        return;
      }
    }
    const nextState = !expandedComments[postId];
    setExpandedComments((prev) => ({ ...prev, [postId]: nextState }));
  };

  const handleSendComment = async (post: Post) => {
    const text = (replyInputByPost[post.id] || "").trim();
    if (!text) {
      toast.error("Please type your comment before sending.");
      return;
    }

    setSubmittingComment((prev) => ({ ...prev, [post.id]: true }));

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id || currentUserId;

      const newCommentObj: CommentItem = {
        id: "c-" + Date.now(),
        post_id: post.id,
        user_id: uid,
        author_name: currentUserName,
        author_baby: currentUserBaby,
        content: text,
        created_at: new Date().toISOString(),
      };

      if (session?.user && !post.id.startsWith("sample-")) {
        const { data: insertedComment } = await supabase
          .from("post_comments")
          .insert({
            post_id: post.id,
            user_id: session.user.id,
            content: text,
          })
          .select()
          .single();

        if (insertedComment?.id) {
          newCommentObj.id = insertedComment.id;
          newCommentObj.created_at = insertedComment.created_at || newCommentObj.created_at;
        }

        // Dispatch Push + Email notifications for @mentions, @all, or post comment
        const parsed = extractMentionsFromText(text, communityMembers, explicitTagsByPost[post.id] || []);
        const eventType = parsed.mentionAll
          ? "mention_all"
          : parsed.mentionedUserIds.length > 0
          ? "mention"
          : "post_comment";

        notifyCommunityActivity({
          eventType,
          postId: post.id,
          actorId: session.user.id,
          actorName: currentUserName,
          contentExcerpt: text,
          postAuthorId: post.user_id,
          mentionedUserIds: parsed.mentionedUserIds,
          mentionAll: parsed.mentionAll,
        });
      }

      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] || []), newCommentObj],
      }));

      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, comments_count: p.comments_count + 1 } : p))
      );

      setReplyInputByPost((prev) => ({ ...prev, [post.id]: "" }));
      setExplicitTagsByPost((prev) => ({ ...prev, [post.id]: [] }));
      toast.success("Comment posted with love! ❤️");
    } catch (err: any) {
      console.error(err);
      toast.error("Could not post comment.");
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [post.id]: false }));
    }
  };

  const handleOpenMotherProfile = (authorName: string, isCurrentUser = false, authorUserId?: string) => {
    const isSelf =
      isCurrentUser ||
      Boolean(authorUserId && currentUserId && currentUserId !== "guest" && authorUserId === currentUserId) ||
      (!authorUserId && (authorName === currentUserName || authorName === "You" || authorName === "You (Mom)"));

    const userPosts = posts.filter((p) => {
      if (isSelf) {
        return p.user_id === currentUserId || p.author_name === currentUserName || p.author_name === "You" || p.author_name === "You (Mom)";
      }
      if (authorUserId && UUID_REGEX.test(authorUserId)) {
        return p.user_id === authorUserId;
      }
      return p.author_name === authorName;
    });

    const isEmily = authorName.toLowerCase().includes("emily") || authorName.toLowerCase().includes("harter");
    const isAuthorAdmin = (isSelf && isAdminUser) || authorName.toLowerCase().includes("admin") || isEmily;
    let userPinnedBadges = isAuthorAdmin 
      ? BADGES.map(b => b.id) 
      : ['pioneer_mother', 'recipes_10', 'master_planner'];

    if (isSelf && !isAdminUser) {
      try {
        const raw = localStorage.getItem("babybites_pinned_badges_v1");
        if (raw) userPinnedBadges = JSON.parse(raw);
      } catch {}
    }

    const targetId = isSelf
      ? currentUserId
      : (authorUserId && UUID_REGEX.test(authorUserId))
      ? authorUserId
      : (isEmily ? "emily-harter" : authorName.toLowerCase().replace(/\s+/g, "-"));

    const followKey = getFollowKey(targetId, authorName);
    const followers = isSelf
      ? getFollowersCount(currentUserId, currentUserName)
      : getFollowersCount(targetId, authorName);
    const following = isEmily
      ? 12
      : (isSelf ? Object.values(followedMoms).filter(Boolean).length : 0);

    let storedBio = "";
    if (isSelf) {
      try {
        storedBio = localStorage.getItem("babybites_mother_bio_v1") || "";
      } catch {}
    }

    const cleanBaby = (currentUserBaby || "").replace(/^mom\s+of\s+/i, "").trim() || "Baby";

    const profileData: MotherProfileData = {
      id: targetId,
      name: isSelf ? currentUserName : (isEmily ? "Emily Harter" : authorName),
      babyName: isSelf ? cleanBaby : (isEmily ? "Sophie" : "Baby"),
      babyAge: isSelf ? "" : (isEmily ? "10 months" : "8 months"),
      avatar: isSelf
        ? currentUserAvatar
        : (userPosts[0]?.author_avatar || ""),
      bio: isSelf
        ? (storedBio ? storedBio.slice(0, 50) : "Loving mom on BabyBites! 🥑✨")
        : (isEmily ? "Mom of Sophie • Pediatric Nutritionist & BLW guide!" : "Loving mother exploring the magic of weaning!"),
      followersCount: followers,
      followingCount: following,
      posts: userPosts.map(p => ({
        id: p.id,
        title: p.title,
        content: p.content,
        mediaUrl: (p.image_urls && p.image_urls[0]) || p.video_url || "",
        mediaUrls: p.image_urls || [],
        mediaType: p.media_type,
        likesCount: p.likes_count,
        commentsCount: p.comments_count,
        createdAt: p.created_at,
      })),
      isVerifiedMother: true,
      pinnedBadges: userPinnedBadges,
      isAdmin: isAuthorAdmin,
      isCurrentUser: isSelf,
      isFollowing: isSelf ? false : !!followedMoms[followKey],
    };
    setProfileModalState({ open: true, profile: profileData });
  };

  return (
    <div className="relative z-10 max-w-xl mx-auto px-3 sm:px-4 py-4 pb-24 text-stone-900 dark:text-stone-100 min-h-screen">
      {/* 1. Authentic Instagram-Style Top Bar */}
      <div className="flex items-center justify-between pb-3 mb-3 bg-white dark:bg-stone-900 px-3.5 sm:px-4 py-3 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm">
        <div className="flex items-center gap-2">
          <h1 className="font-serif text-2xl sm:text-3xl font-extrabold text-[#1E5E3A] dark:text-emerald-400 tracking-tight flex items-center gap-1.5 cursor-pointer">
            <span>BabyGram</span>
            <span className="text-xs text-stone-400 dark:text-stone-500 font-sans font-normal pt-1">⌄</span>
          </h1>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAF5EF] dark:bg-emerald-950/80 text-[#1E5E3A] dark:text-emerald-300 border border-[#CCE0D2] dark:border-emerald-800/60 hidden sm:inline-block">
            Moms Club
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Create Post Button (+) - Opens Instagram Creation Flow (Image 3 & 4) */}
          <button
            onClick={() => setIsNewPostOpen(true)}
            title="Create New Post"
            className="w-9 h-9 rounded-full bg-white dark:bg-stone-800/90 border border-[#EBE8DF] dark:border-stone-700/60 text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 hover:border-[#CCE0D2] flex items-center justify-center shadow-xs transition-transform hover:scale-105"
          >
            <Plus className="w-5 h-5 stroke-[2.3]" />
          </button>

          {/* Activity / Notifications (Heart) */}
          <button
            onClick={async () => {
              const parts: string[] = [];
              if (notificationSummary.newPosts > 0) parts.push(`${notificationSummary.newPosts} new post(s)`);
              if (notificationSummary.newStories > 0) parts.push(`${notificationSummary.newStories} new story(s)`);
              if (notificationSummary.newComments > 0) parts.push(`${notificationSummary.newComments} comment(s)`);
              if (notificationSummary.newLikes > 0) parts.push(`${notificationSummary.newLikes} like(s)`);
              if (notificationSummary.unreadDms > 0) parts.push(`${notificationSummary.unreadDms} unread message(s)`);
              await markAllAsRead();
              toast.info(
                parts.length > 0
                  ? `Community updates: ${parts.join(", ")} 💕`
                  : "You're all caught up! When moms post, like, or comment, alerts appear here. 💕"
              );
            }}
            title="Activity Notifications"
            className="w-9 h-9 rounded-full bg-white dark:bg-stone-800/90 border border-[#EBE8DF] dark:border-stone-700/60 text-gray-700 dark:text-stone-300 hover:text-rose-500 dark:hover:text-rose-400 flex items-center justify-center relative shadow-xs transition-transform hover:scale-105"
          >
            <Heart className="w-4 h-4" />
            {communityUnread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white dark:ring-stone-900">
                {communityUnread > 99 ? "99+" : communityUnread}
              </span>
            )}
          </button>

          {/* Direct Messages (DMs) Button - Opens Inbox */}
          <button
            onClick={() => {
              setTargetDMMom(null);
              setIsDMOpen(true);
            }}
            title="Direct Messages"
            className="w-9 h-9 rounded-full bg-white dark:bg-stone-800/90 border border-[#EBE8DF] dark:border-stone-700/60 text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 flex items-center justify-center relative shadow-xs transition-transform hover:scale-105"
          >
            <Send className="w-4 h-4" />
          </button>

          {/* Current Mom Profile Button */}
          <button
            onClick={() => handleOpenMotherProfile("You (Mom)", true)}
            title="My Profile"
            className="w-9 h-9 rounded-full p-0.5 bg-gradient-to-tr from-[#1E5E3A] via-[#48B774] to-[#F3A847] shadow-xs hover:scale-105 transition-transform overflow-hidden flex items-center justify-center"
          >
            {renderAuthorAvatar(currentUserName, currentUserAvatar, "w-full h-full text-xs")}
          </button>
        </div>
      </div>

      {/* 2. Instagram Stories Bar (Requirement 4: Unviewed first, viewed last with gray ring) */}
      <CommunityStories
        onAddStoryClick={() => setIsStoryModalOpen(true)}
        customStories={customStories}
        followedMoms={followedMoms}
        isAdminUser={isAdminUser}
        onAuthorClick={(name) => handleOpenMotherProfile(name)}
      />

      {/* Quick Question / Text Post Bar */}
      <div className="rounded-[28px] bg-[#FAF7F0] border border-[#E8E1D3] p-4 shadow-xs mb-6 transition-all">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#E8F3ED] text-[#1E5E3A] font-bold flex items-center justify-center shrink-0 border border-emerald-600/20 shadow-xs">
            {currentUserAvatar ? (
              <img src={currentUserAvatar} alt="Avatar" className="w-full h-full rounded-full object-cover" />
            ) : (
              currentUserName ? currentUserName.charAt(0).toUpperCase() : 'M'
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setInitialPostMode("text");
              setIsNewPostOpen(true);
            }}
            className="flex-1 text-left px-4 py-2.5 rounded-full bg-white text-[#7D766C] text-xs sm:text-sm hover:bg-[#F5F0E6] transition-colors cursor-pointer border border-[#E8E1D3] hover:border-[#DDD5C7] shadow-xs"
          >
            Have a question or weaning tip? Ask other mothers...
          </button>
        </div>
        
        <div className="mt-3 pt-2.5 border-t border-[#E8E1D3] flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => {
              setInitialPostMode("text");
              setIsNewPostOpen(true);
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-[#1E5E3A] hover:text-[#16482C] transition-colors cursor-pointer"
          >
            <span>💬 Ask a Question</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInitialPostMode("media");
              setIsNewPostOpen(true);
            }}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#5A544B] hover:text-[#2C2720] transition-colors cursor-pointer"
          >
            <span>📷 Share Photo / Video</span>
          </button>
        </div>
      </div>

      {/* 3. Instagram-Style Continuous Feed */}
      <div className="space-y-6">
        {isLoadingFeed ? (
          <div className="text-center py-16 text-gray-400 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#1E5E3A]" />
            <span>Loading community feed...</span>
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-[28px] bg-white dark:bg-stone-900 border border-[#EBE8DF] dark:border-stone-800 p-8 sm:p-10 text-center space-y-4 shadow-md">
            <div className="w-16 h-16 rounded-full bg-[#EAF5EF] dark:bg-emerald-950 text-[#1E5E3A] dark:text-emerald-300 flex items-center justify-center mx-auto shadow-xs">
              <Sparkles className="w-8 h-8 stroke-[1.5]" />
            </div>
            <h3 className="font-serif text-2xl font-black text-stone-900 dark:text-stone-100 tracking-tight">
              Welcome to Moms' Community!
            </h3>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 max-w-sm mx-auto leading-relaxed font-medium">
              No posts have been shared yet. Be the very first mother to post a baby weaning photo, video, or recipe milestone!
            </p>
            <Button
              onClick={() => setIsNewPostOpen(true)}
              className="rounded-full bg-[#1E5E3A] hover:bg-[#16472c] text-white text-xs px-7 py-3 font-bold shadow-md hover:scale-105 transition-transform"
            >
              Share First Post 🥑
            </Button>
          </div>
        ) : (
          posts.map((post) => {
            const isExpanded = !!expandedComments[post.id];
            const postComments = commentsByPost[post.id] || [];
            const currentReply = replyInputByPost[post.id] || "";
            const isPostingReply = !!submittingComment[post.id];
            const hasMedia = (post.image_urls && post.image_urls.length > 0) || !!post.video_url;
            const isVideo = post.media_type === "video";
            const mediaSrc = (post.image_urls && post.image_urls[0]) || post.video_url || null;
            const followKey = getFollowKey(post.user_id, post.author_name);
            const isFollowing = !!followedMoms[followKey];
            const followersCount = getFollowersCount(post.user_id, post.author_name);
            const isHeartPopping = !!heartPops[post.id];
            const isOwnPost = Boolean(
              (currentUserId && currentUserId !== "guest" && post.user_id === currentUserId) ||
              (!post.user_id && (post.author_name === currentUserName || post.author_name === "You" || post.author_name === "You (Mom)"))
            );
            const canDelete = isAdminUser || isOwnPost;

            return (
              <article
                key={post.id}
                className="rounded-[28px] bg-white dark:bg-[#161c18] border border-[#EBE8DF] dark:border-stone-800 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.06)] overflow-hidden transition-all duration-200 mb-6"
              >
                {/* 1. Instagram Post Header */}
                <div className="p-3 sm:p-4 flex items-center justify-between">
                  <div
                    className="flex items-center gap-3 cursor-pointer"
                    onClick={() => handleOpenMotherProfile(post.author_name, isOwnPost, post.user_id)}
                  >
                    {/* Avatar with authentic Instagram gradient ring */}
                    <div className="w-10 h-10 rounded-full p-[2px] bg-gradient-to-tr from-[#F59E0B] via-[#E1306C] to-[#833AB4] shrink-0 overflow-hidden flex items-center justify-center">
                      {renderAuthorAvatar(post.author_name, post.author_avatar, "w-full h-full")}
                    </div>

                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4 className="text-xs sm:text-sm font-bold text-gray-900 dark:text-stone-100 leading-tight hover:underline flex items-center gap-1.5">
                          {post.author_name}
                          <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 fill-sky-500 text-white shrink-0" />
                        </h4>
                        <span className="text-[10px] bg-[#EAF5EF] dark:bg-emerald-950/70 text-[#1E5E3A] dark:text-emerald-300 px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                          {post.author_baby}
                        </span>
                        <span className="text-[10px] bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 px-2 py-0.5 rounded-full font-medium">
                          {followersCount.toLocaleString()} {followersCount === 1 ? "follower" : "followers"}
                        </span>
                      </div>
                      <span className="text-[10px] text-gray-400 dark:text-stone-500">
                        {new Date(post.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })} • BabyGram {post.location ? `• 📍 ${post.location}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Follow Button - Never allow following oneself */}
                    {!isOwnPost && (
                      <Button
                        size="sm"
                        onClick={() => handleToggleFollow(post.user_id, post.author_name || "")}
                        className={`rounded-full h-7 px-3 text-[11px] font-bold transition-all shadow-xs active:scale-95 cursor-pointer ${
                          isFollowing
                            ? "bg-[#FAF7F0] border border-[#E8E1D3] text-[#1E5E3A] hover:bg-[#F5F0E6]"
                            : "bg-[#1E5E3A] hover:bg-[#16482C] text-white shadow-xs"
                        }`}
                      >
                        {isFollowing ? (
                          <span className="flex items-center gap-1 text-[#1E5E3A]">
                            <UserCheck className="w-3.5 h-3.5" /> Following
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-white">
                            <UserPlus className="w-3.5 h-3.5" /> Follow
                          </span>
                        )}
                      </Button>
                    )}

                    {/* 3-dots Menu with Delete & Report */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-stone-200">
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="rounded-xl text-xs dark:bg-stone-900 dark:border-stone-800">
                        <DropdownMenuItem
                          onClick={() => handleToggleSave(post.id)}
                          className="cursor-pointer"
                        >
                          <Bookmark className="w-3.5 h-3.5 mr-2" />
                          {savedPosts[post.id] ? "Remove from Saved" : "Save Post"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => handleSharePost(post)}
                          className="cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5 mr-2" />
                          Share Post
                        </DropdownMenuItem>

                        {/* Requirement 1: Delete Post */}
                        {canDelete && (
                          <DropdownMenuItem
                            onClick={() => handleDeletePost(post.id)}
                            className="cursor-pointer text-rose-600 focus:text-rose-600 font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-2 text-rose-600" />
                            Delete Post
                          </DropdownMenuItem>
                        )}

                        {/* Requirement 2: Report Post */}
                        <DropdownMenuItem
                          onClick={() => handleReportPost(post)}
                          className="cursor-pointer text-amber-600 focus:text-amber-600"
                        >
                          <Flag className="w-3.5 h-3.5 mr-2 text-amber-600" />
                          Report to Admin
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* 
                  Requirement 3: Media displayed in ORIGINAL size/ratio WITHOUT CROPPING!
                  Uses object-contain with max-h-[750px] so full height and width are preserved.
                */}
                {/* Text-Only Post Content Bubble */}
                {!hasMedia && (
                  <div className="px-5 py-4 my-2 mx-3 sm:mx-4 bg-gradient-to-br from-[#FAF9F5] to-[#EAF5EF]/50 dark:from-stone-900/90 dark:to-[#16221a] rounded-2xl border border-emerald-100/80 dark:border-stone-800 shadow-2xs">
                    <p className="text-sm sm:text-base text-stone-900 dark:text-stone-100 font-sans leading-relaxed whitespace-pre-line font-medium">
                      {renderTextWithMentions(post.content)}
                    </p>
                  </div>
                )}

                {/* Multi-photo Carousel or Single Media */}
                {hasMedia && !isVideo && post.image_urls && post.image_urls.length > 1 ? (
                  <PostCarousel
                    images={post.image_urls}
                    postTitle={post.title}
                    onDoubleTap={() => handleDoubleTapPhoto(post.id)}
                    isHeartPopping={isHeartPopping}
                  />
                ) : hasMedia ? (
                  <div
                    className="relative w-full bg-stone-950/95 dark:bg-black cursor-pointer overflow-hidden select-none flex items-center justify-center min-h-[220px]"
                    onDoubleClick={() => handleDoubleTapPhoto(post.id)}
                  >
                    {isVideo ? (
                      <video
                        src={mediaSrc!}
                        poster={post.video_thumbnail}
                        controls
                        muted={mutedVideos[post.id] ?? false}
                        playsInline
                        className="w-full max-h-[750px] object-contain block mx-auto"
                      />
                    ) : (
                      <img
                        src={mediaSrc!}
                        alt={post.title}
                        className="w-full max-h-[750px] object-contain block mx-auto"
                        loading="lazy"
                      />
                    )}

                    {/* Video sound toggle overlay */}
                    {isVideo && (
                      <button
                        type="button"
                        onClick={(e) => toggleVideoMute(post.id, e)}
                        className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors z-20 shadow-md"
                        title={mutedVideos[post.id] ? "Unmute" : "Mute"}
                      >
                        {mutedVideos[post.id] ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}

                    {/* Blooming Pop Heart on Double Tap */}
                    {isHeartPopping && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in duration-300 z-30">
                        <Heart className="w-24 h-24 text-white fill-white drop-shadow-2xl scale-125 transition-transform animate-pulse" />
                      </div>
                    )}
                  </div>
                ) : null}

                {/* 3. Instagram Action Bar */}
                <div className="p-4 pt-3 pb-2 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    {/* Heart (Like) Button */}
                    <button
                      onClick={() => handleLike(post.id)}
                      className="flex items-center gap-1.5 focus:outline-none transition-transform active:scale-125"
                      title="Like"
                    >
                      <Heart
                        className={`w-6 h-6 transition-all duration-200 ${
                          post.user_has_liked
                            ? "fill-rose-500 text-rose-500 scale-110 drop-shadow-xs"
                            : "text-gray-700 dark:text-stone-300 hover:text-rose-500"
                        }`}
                      />
                    </button>

                    {/* Comment Button */}
                    <button
                      onClick={() => toggleComments(post.id)}
                      className="text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 transition-colors focus:outline-none"
                      title="Comment"
                    >
                      <MessageCircle className="w-6 h-6" />
                    </button>

                    {/* Send / Direct Message Button */}
                    <button
                      onClick={() => {
                        setTargetDMMom({
                          id: post.author_name,
                          name: post.author_name,
                          babyName: post.author_baby?.split("•")[0]?.trim() || "Baby",
                          babyAge: post.author_baby?.split("•")[1]?.trim() || "8m",
                          avatar: post.author_avatar || "",
                          bio: "",
                          followersCount: 0,
                          followingCount: 0,
                          posts: [],
                        });
                        setIsDMOpen(true);
                      }}
                      title={`Message ${post.author_name}`}
                      className="text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 transition-colors focus:outline-none"
                    >
                      <Send className="w-5 h-5 -rotate-12" />
                    </button>

                    {/* Share Button */}
                    <button
                      onClick={() => handleSharePost(post)}
                      className="text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400 transition-colors focus:outline-none"
                      title="Share"
                    >
                      <Share2 className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Bookmark / Save Button */}
                  <button
                    onClick={() => handleToggleSave(post.id)}
                    className="focus:outline-none transition-transform active:scale-125"
                    title={savedPosts[post.id] ? "Saved" : "Save"}
                  >
                    <Bookmark
                      className={`w-6 h-6 transition-colors ${
                        savedPosts[post.id]
                          ? "fill-[#1E5E3A] text-[#1E5E3A] dark:fill-emerald-400 dark:text-emerald-400"
                          : "text-gray-700 dark:text-stone-300 hover:text-forest dark:hover:text-emerald-400"
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Likes Count - Only shown when actual likes exist, zero fake names */}
                {post.likes_count > 0 && (
                  <div className="px-4 pb-1">
                    <span className="text-xs font-bold text-gray-900 dark:text-stone-100">
                      {post.likes_count === 1
                        ? (post.user_has_liked ? "1 like (liked by you)" : "1 like")
                        : `${post.likes_count} likes`}
                    </span>
                  </div>
                )}

                {/* 5. Instagram Caption with "more" / "less" expansion (for media posts) */}
                {hasMedia && (
                  <div className="px-4 pb-2">
                    <p className="text-xs text-gray-800 dark:text-stone-200 leading-relaxed">
                      <span
                        onClick={() => handleOpenMotherProfile(post.author_name)}
                        className="font-bold text-gray-900 dark:text-stone-100 mr-1.5 cursor-pointer hover:underline inline-flex items-center gap-1"
                      >
                        {post.author_name}
                        <CheckCircle2 className="w-3 h-3 text-[#0095F6] fill-[#0095F6] text-white" />
                      </span>
                      {post.content.length > 120 && !expandedCaptions[post.id] ? (
                        <>
                          <span>{renderTextWithMentions(post.content.slice(0, 120).trim())}<span>... </span></span>
                          <button
                            type="button"
                            onClick={() => setExpandedCaptions((prev) => ({ ...prev, [post.id]: true }))}
                            className="font-bold text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 cursor-pointer text-[11px] inline ml-0.5"
                          >
                            more
                          </button>
                        </>
                      ) : (
                        <>
                          <span>{renderTextWithMentions(post.content)} </span>
                          {post.content.length > 120 && (
                            <button
                              type="button"
                              onClick={() => setExpandedCaptions((prev) => ({ ...prev, [post.id]: false }))}
                              className="text-stone-400 hover:text-stone-600 dark:text-stone-500 dark:hover:text-stone-300 font-medium cursor-pointer text-[10px] inline ml-1"
                            >
                              less
                            </button>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                )}

                {/* 6. Social Comments Preview (Admin staging) or legacy inline comments */}
                {isStagingEnabled ? (
                  <div className="px-4 pb-3">
                    {postComments.slice(-2).length > 0 && (
                      <div className="space-y-1 mb-1.5">
                        {postComments.slice(-2).map((c) => (
                          <div
                            key={c.id}
                            onClick={() => setActiveCommentsPost(post)}
                            className="text-xs leading-snug cursor-pointer hover:opacity-85"
                          >
                            <span className="font-bold text-gray-900 dark:text-stone-100 mr-1.5">{c.author_name}</span>
                            <span className="text-gray-700 dark:text-stone-300">{renderTextWithMentions(c.content)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {(post.comments_count > 0 || postComments.length > 0) && (
                      <button
                        type="button"
                        onClick={() => setActiveCommentsPost(post)}
                        className="text-xs text-stone-500 dark:text-stone-400 hover:text-[#1E5E3A] dark:hover:text-emerald-400 font-semibold mb-2 block cursor-pointer"
                      >
                        View all {Math.max(post.comments_count, postComments.length)}{" "}
                        {Math.max(post.comments_count, postComments.length) === 1 ? "comment" : "comments"}
                      </button>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendComment(post);
                      }}
                      className="flex items-center gap-2 pt-1.5 border-t border-[#EBE8DF]/50 dark:border-stone-800/50"
                    >
                      <MentionInput
                        mode="input"
                        placeholder="Add a comment... use @ to mention or @all"
                        value={currentReply}
                        onChange={(val) =>
                          setReplyInputByPost((prev) => ({ ...prev, [post.id]: val }))
                        }
                        members={communityMembers}
                        onTaggedMember={(m) =>
                          setExplicitTagsByPost((prev) => ({
                            ...prev,
                            [post.id]: [...(prev[post.id] || []), m],
                          }))
                        }
                        onSubmit={() => handleSendComment(post)}
                        className="w-full text-xs bg-transparent border-0 text-gray-800 dark:text-stone-200 placeholder-gray-400 dark:placeholder-stone-500 focus:outline-none py-1 px-0"
                      />
                      {currentReply.trim() && (
                        <button
                          type="submit"
                          disabled={isPostingReply}
                          className="text-xs font-bold text-[#1E5E3A] dark:text-emerald-400 hover:opacity-80 transition-opacity disabled:opacity-50 shrink-0"
                        >
                          {isPostingReply ? "..." : "Post"}
                        </button>
                      )}
                    </form>
                  </div>
                ) : (
                  <div className="px-4 pb-3">
                    {post.comments_count > 0 && (
                      <button
                        onClick={() => toggleComments(post.id)}
                        className="text-xs text-gray-500 dark:text-stone-400 hover:text-gray-700 font-medium mb-2 block"
                      >
                        {isExpanded
                          ? "Hide comments"
                          : `View all ${post.comments_count} ${post.comments_count === 1 ? "comment" : "comments"}`}
                      </button>
                    )}
                    {isExpanded && (
                      <div className="space-y-2 mb-3 bg-gray-50/70 dark:bg-stone-900/50 p-3 rounded-2xl border border-gray-100 dark:border-stone-800/60 max-h-48 overflow-y-auto no-scrollbar">
                        {postComments.length === 0 ? (
                          <p className="text-[11px] text-gray-400 dark:text-stone-500 italic">No comments yet. Be the first to cheer this mom!</p>
                        ) : (
                          postComments.map((c) => (
                            <div key={c.id} className="text-xs">
                              <span className="font-bold text-gray-900 dark:text-stone-200 mr-1.5">{c.author_name}</span>
                              <span className="text-gray-700 dark:text-stone-300">{c.content}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSendComment(post);
                      }}
                      className="flex items-center gap-2 pt-1 border-t border-[#EBE8DF]/50 dark:border-stone-800/50"
                    >
                      <input
                        type="text"
                        placeholder="Add a comment with love..."
                        value={currentReply}
                        onChange={(e) =>
                          setReplyInputByPost((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        className="flex-1 text-xs bg-transparent border-0 text-gray-800 dark:text-stone-200 placeholder-gray-400 dark:placeholder-stone-500 focus:outline-none focus:ring-0 py-1 px-0"
                      />
                      {currentReply.trim() && (
                        <button
                          type="submit"
                          disabled={isPostingReply}
                          className="text-xs font-bold text-[#0095F6] hover:text-[#1877F2] transition-colors disabled:opacity-50"
                        >
                          {isPostingReply ? "..." : "Post"}
                        </button>
                      )}
                    </form>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Mother Profile Modal */}
      <MotherProfileModal
        isOpen={profileModalState.open}
        onClose={() => setProfileModalState({ open: false, profile: null })}
        profile={profileModalState.profile}
        onToggleFollow={() => {
          if (profileModalState.profile) {
            handleToggleFollow(profileModalState.profile.id, profileModalState.profile.name);
          }
        }}
        onOpenDM={(mom) => {
          setTargetDMMom(mom);
          setIsDMOpen(true);
        }}
        onUpdateProfile={(updated) => {
          if (updated.name) setCurrentUserName(updated.name);
          if (updated.babyName) setCurrentUserBaby(`Mom of ${updated.babyName}`);
          if (profileModalState.profile) {
            setProfileModalState({
              open: true,
              profile: {
                ...profileModalState.profile,
                ...updated,
              },
            });
          }
        }}
      />

      {/* Direct Messages (DM) Modal */}
      <DirectMessagesModal
        isOpen={isDMOpen}
        onClose={() => setIsDMOpen(false)}
        targetMom={targetDMMom}
        isAdminUser={isAdminUser}
        currentUserAvatar={currentUserAvatar}
        currentUserName={currentUserName}
      />

      {/* Requirement 5: Create Story Modal (Instagram 2-step flow: Image 1 & Image 2) */}
      <CreateStoryModal
        isOpen={isStoryModalOpen}
        onClose={() => setIsStoryModalOpen(false)}
        onStoryCreated={(newStory) => {
          setCustomStories((prev) => [newStory, ...prev]);
        }}
        currentUserAvatar={currentUserAvatar}
        currentUserName={currentUserName}
        currentUserBaby={currentUserBaby}
      />

      {/* Requirement 5: Create Post Modal (Instagram 2-step flow: Image 3 & Image 4) */}
      <CreatePostModal
        isOpen={isNewPostOpen}
        initialMode={initialPostMode}
        onClose={() => setIsNewPostOpen(false)}
        members={communityMembers}
        onPostCreated={(newPost) => {
          setPosts((prev) => {
            if (prev.some((p) => p.id === newPost.id)) return prev;
            return [newPost, ...prev];
          });
        }}
        currentUser={{
          id: currentUserId,
          name: currentUserName,
          baby: currentUserBaby,
          avatar: currentUserAvatar,
        }}
      />

      {/* Social Media Style Comments Sheet / Drawer */}
      <CommentsDrawer
        isOpen={!!activeCommentsPost}
        onClose={() => setActiveCommentsPost(null)}
        post={activeCommentsPost}
        members={communityMembers}
        currentUser={{
          id: currentUserId,
          name: currentUserName,
          baby: currentUserBaby,
          avatar: currentUserAvatar,
          isAdmin: isAdminUser,
        }}
        onCommentAdded={(postId, newComment) => {
          setCommentsByPost((prev) => ({
            ...prev,
            [postId]: [...(prev[postId] || []), newComment],
          }));
          setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p))
          );
        }}
        onCommentsSynced={(postId, syncedComments: DrawerCommentItem[]) => {
          setCommentsByPost((prev) => ({
            ...prev,
            [postId]: syncedComments,
          }));
          setPosts((prev) =>
            prev.map((p) => (p.id === postId ? { ...p, comments_count: syncedComments.length } : p))
          );
        }}
        onCommentDeleted={(postId, commentId) => {
          setCommentsByPost((prev) => ({
            ...prev,
            [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
          }));
          setPosts((prev) =>
            prev.map((p) =>
              p.id === postId ? { ...p, comments_count: Math.max(0, p.comments_count - 1) } : p
            )
          );
        }}
        onOpenProfile={(authorName, uid) => {
          setActiveCommentsPost(null);
          handleOpenMotherProfile(authorName, false, uid);
        }}
      />

      {/* Requirement 2: Report Post Modal */}
      <ReportPostModal
        isOpen={isReportOpen}
        onClose={() => {
          setIsReportOpen(false);
          setPostToReport(null);
        }}
        post={postToReport}
        reporterName={currentUserName}
        reporterId={currentUserId}
      />
    </div>
  );
};

export default Community;
