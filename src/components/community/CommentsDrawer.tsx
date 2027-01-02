import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { X, Send, Reply, Trash2, CheckCircle2, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import MentionInput from "./MentionInput";
import {
  CommunityMember,
  extractMentionsFromText,
  notifyCommunityActivity,
  renderTextWithMentions,
} from "@/services/communityNotifyService";

export interface DrawerCommentItem {
  id: string;
  post_id: string;
  user_id: string;
  author_name: string;
  author_baby?: string;
  author_avatar?: string;
  content: string;
  created_at: string;
}

interface CommentsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  post: {
    id: string;
    user_id: string;
    author_name: string;
    author_avatar?: string;
    title: string;
    content: string;
    comments_count: number;
  } | null;
  members: CommunityMember[];
  currentUser: {
    id: string;
    name: string;
    baby?: string;
    avatar?: string;
    isAdmin?: boolean;
  };
  onCommentAdded: (postId: string, comment: DrawerCommentItem) => void;
  onCommentsSynced: (postId: string, comments: DrawerCommentItem[]) => void;
  onCommentDeleted: (postId: string, commentId: string) => void;
  onOpenProfile?: (authorName: string, userId?: string) => void;
}

const renderAvatar = (name: string, avatarUrl?: string) => {
  const isReal = avatarUrl && !avatarUrl.includes("unsplash.com");
  if (isReal) {
    return <img src={avatarUrl} alt={name} className="w-8 h-8 rounded-full object-cover shrink-0 border border-stone-200 dark:border-stone-700" />;
  }
  const initials = (name || "M")
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() || "")
    .join("");
  return (
    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#1E5E3A] to-[#34A853] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
      {initials || "M"}
    </div>
  );
};

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  isOpen,
  onClose,
  post,
  members,
  currentUser,
  onCommentAdded,
  onCommentsSynced,
  onCommentDeleted,
  onOpenProfile,
}) => {
  const [comments, setComments] = useState<DrawerCommentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{ userId: string; authorName: string } | null>(null);
  const [explicitTags, setExplicitTags] = useState<Array<{ id: string; name: string }>>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const memberById = new Map(members.map((m) => [m.id, m]));

  useEffect(() => {
    if (!isOpen || !post) return;
    setReplyTarget(null);
    setText("");
    setExplicitTags([]);

    let cancelled = false;
    const fetchLiveComments = async () => {
      setLoading(true);
      try {
        const { data: rows, error } = await supabase
          .from("post_comments")
          .select("id, post_id, user_id, content, created_at")
          .eq("post_id", post.id)
          .order("created_at", { ascending: true });

        if (error) throw error;

        const commentUserIds = [...new Set((rows || []).map((r: any) => r.user_id).filter(Boolean))];
        const missingIds = commentUserIds.filter((uid) => !memberById.has(uid));

        const extraProfiles: Record<string, CommunityMember> = {};
        if (missingIds.length > 0) {
          const { data: profs } = await supabase
            .from("profiles")
            .select("id, mother_name, full_name, baby_name, avatar_url")
            .in("id", missingIds);
          (profs || []).forEach((p: any) => {
            const name = (p.mother_name || p.full_name || "").trim() || "Community Mom";
            extraProfiles[p.id] = {
              id: p.id,
              name,
              baby: p.baby_name ? `Mom of ${p.baby_name}` : undefined,
              avatar: p.avatar_url || "",
            };
          });
        }

        const mapped: DrawerCommentItem[] = (rows || []).map((c: any) => {
          const prof = memberById.get(c.user_id) || extraProfiles[c.user_id];
          const isMe = c.user_id === currentUser.id;
          return {
            id: c.id,
            post_id: c.post_id,
            user_id: c.user_id,
            author_name: prof?.name || (isMe ? currentUser.name : "Community Mom"),
            author_baby: prof?.baby || (isMe ? currentUser.baby : undefined),
            author_avatar: prof?.avatar || (isMe ? currentUser.avatar : ""),
            content: c.content,
            created_at: c.created_at,
          };
        });

        if (!cancelled) {
          setComments(mapped);
          onCommentsSynced(post.id, mapped);
        }
      } catch (err) {
        console.warn("Could not load live comments:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchLiveComments();
    return () => {
      cancelled = true;
    };
  }, [isOpen, post?.id]);

  const handleSelectReply = (comment: DrawerCommentItem) => {
    setReplyTarget({ userId: comment.user_id, authorName: comment.author_name });
    setExplicitTags((prev) => [...prev, { id: comment.user_id, name: comment.author_name }]);
    const prefix = `@${comment.author_name} `;
    setText((prev) => (prev.startsWith(prefix) ? prev : `${prefix}${prev.trimStart()}`));
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!post) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id || currentUser.id;
      if (!session?.user) {
        toast.error("Please sign in to post a comment.");
        return;
      }

      const { data: inserted, error } = await supabase
        .from("post_comments")
        .insert({
          post_id: post.id,
          user_id: uid,
          content: trimmed,
        })
        .select()
        .single();

      if (error) throw error;

      const created: DrawerCommentItem = {
        id: inserted?.id || `c-${Date.now()}`,
        post_id: post.id,
        user_id: uid,
        author_name: currentUser.name,
        author_baby: currentUser.baby,
        author_avatar: currentUser.avatar,
        content: trimmed,
        created_at: inserted?.created_at || new Date().toISOString(),
      };

      setComments((prev) => [...prev, created]);
      onCommentAdded(post.id, created);

      // Parse mentions (@Name + @all) & notify via Push + Email
      const parsed = extractMentionsFromText(trimmed, members, explicitTags);
      const eventType = parsed.mentionAll
        ? "mention_all"
        : parsed.mentionedUserIds.length > 0
        ? "mention"
        : replyTarget
        ? "comment_reply"
        : "post_comment";

      notifyCommunityActivity({
        eventType,
        postId: post.id,
        actorId: uid,
        actorName: currentUser.name,
        contentExcerpt: trimmed,
        postAuthorId: post.user_id,
        replyToUserId: replyTarget?.userId || null,
        mentionedUserIds: parsed.mentionedUserIds,
        mentionAll: parsed.mentionAll,
      });

      setText("");
      setReplyTarget(null);
      setExplicitTags([]);
    } catch (err) {
      console.error("Failed to submit comment:", err);
      toast.error("Could not post comment right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (comment: DrawerCommentItem) => {
    if (!post) return;
    try {
      const { error } = await supabase.from("post_comments").delete().eq("id", comment.id);
      if (error) throw error;
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      onCommentDeleted(post.id, comment.id);
      toast.success("Comment removed");
    } catch {
      toast.error("Could not delete comment.");
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="h-[82vh] sm:max-w-lg sm:mx-auto rounded-t-[28px] p-0 flex flex-col bg-[#FAF9F5] dark:bg-[#121614] border-t border-[#E6E0D3] dark:border-stone-800"
      >
        <SheetHeader className="px-5 py-3.5 border-b border-[#ECE6DA] dark:border-stone-800 bg-white dark:bg-[#161c18] rounded-t-[28px] shrink-0">
          <div className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mb-2" />
          <SheetTitle className="text-center text-sm font-bold text-gray-900 dark:text-stone-100 flex items-center justify-center gap-2">
            <MessageCircle className="w-4 h-4 text-[#1E5E3A]" />
            <span>Comments ({comments.length || post?.comments_count || 0})</span>
          </SheetTitle>
          {post && (
            <p className="text-[11px] text-center text-gray-500 dark:text-stone-400 line-clamp-1">
              On <strong className="text-gray-700 dark:text-stone-200">{post.author_name}</strong>&rsquo;s post
            </p>
          )}
        </SheetHeader>

        {/* Scrollable Comment List */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-stone-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#1E5E3A]" />
              <span>Loading comments...</span>
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-12 px-4">
              <MessageCircle className="w-10 h-10 text-stone-300 dark:text-stone-700 mx-auto mb-2" />
              <p className="text-sm font-bold text-gray-800 dark:text-stone-200">No comments yet</p>
              <p className="text-xs text-gray-500 dark:text-stone-400 mt-1">
                Start the conversation! Type <span className="font-bold text-[#1E5E3A]">@</span> to tag a mom or{" "}
                <span className="font-bold text-amber-700">@all</span> to tag everyone.
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const isMine = c.user_id === currentUser.id;
              const canDelete = isMine || currentUser.isAdmin;
              const isEmily = c.author_name.toLowerCase().includes("emily");
              let timeAgo = "just now";
              try {
                timeAgo = formatDistanceToNow(new Date(c.created_at), { addSuffix: true });
              } catch {}

              return (
                <div key={c.id} className="flex items-start gap-2.5 group">
                  <button
                    type="button"
                    onClick={() => onOpenProfile && onOpenProfile(c.author_name, c.user_id)}
                    className="shrink-0 mt-0.5"
                  >
                    {renderAvatar(c.author_name, c.author_avatar)}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="bg-white dark:bg-[#19201c] border border-[#ECE7DC] dark:border-stone-800 rounded-2xl px-3.5 py-2.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onOpenProfile && onOpenProfile(c.author_name, c.user_id)}
                            className="text-xs font-bold text-gray-900 dark:text-stone-100 hover:underline flex items-center gap-1"
                          >
                            <span>{c.author_name}</span>
                            {isEmily && (
                              <CheckCircle2 className="w-3 h-3 text-sky-500 fill-sky-500 text-white shrink-0" />
                            )}
                          </button>
                          {c.author_baby && (
                            <span className="text-[10px] text-[#1E5E3A] dark:text-emerald-400 font-semibold">
                              • {c.author_baby}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 dark:text-stone-500 shrink-0">
                          {timeAgo}
                        </span>
                      </div>

                      <p className="text-xs sm:text-[13px] text-gray-800 dark:text-stone-200 leading-relaxed whitespace-pre-wrap break-words">
                        {renderTextWithMentions(c.content)}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 px-2 mt-1">
                      <button
                        type="button"
                        onClick={() => handleSelectReply(c)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 hover:text-[#1E5E3A] dark:text-stone-400 dark:hover:text-emerald-400 transition-colors"
                      >
                        <Reply className="w-3 h-3" />
                        <span>Reply</span>
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(c)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Bottom Composer with @mention & @all autocomplete */}
        <div className="shrink-0 border-t border-[#E6E0D3] dark:border-stone-800 bg-white dark:bg-[#161c18] p-3 pb-5 sm:pb-3">
          {replyTarget && (
            <div className="flex items-center justify-between px-3 py-1.5 mb-2 rounded-xl bg-[#EAF5EE] dark:bg-emerald-950/50 text-xs text-[#1E5E3A] dark:text-emerald-300 font-semibold">
              <span>Replying to @{replyTarget.authorName}</span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="p-0.5 hover:bg-white/60 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            {renderAvatar(currentUser.name, currentUser.avatar)}
            <div className="flex-1 bg-[#FAF7F0] dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-700 rounded-full px-3.5 py-2 flex items-center">
              <MentionInput
                inputRef={inputRef}
                mode="input"
                value={text}
                onChange={setText}
                members={members}
                onTaggedMember={(m) => setExplicitTags((prev) => [...prev, m])}
                onSubmit={() => handleSubmit()}
                placeholder="Write a comment... use @ to tag or @all"
                className="w-full bg-transparent text-xs sm:text-sm text-gray-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !text.trim()}
              className="w-9 h-9 rounded-full bg-[#1E5E3A] hover:bg-[#164a2d] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-transform active:scale-95"
              title="Post comment"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default CommentsDrawer;
