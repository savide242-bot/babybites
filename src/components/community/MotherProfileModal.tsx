import React, { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  Heart, MessageCircle, UserPlus, UserCheck, Send, 
  Baby, Sparkles, Film, Image as ImageIcon, CheckCircle2, Edit3,
  Trophy, ExternalLink, ArrowLeft, X, Layers
} from "lucide-react";
import { Link } from "react-router-dom";
import { BADGES } from "@/hooks/useGamification";
import { openBadgeDetail } from "@/components/gamification/BadgeDetailModal";
import { PostCarousel } from "@/components/community/PostCarousel";
import { toast } from "sonner";

export interface MotherProfileData {
  id: string;
  name: string;
  babyName: string;
  babyAge: string;
  avatar: string;
  bio: string;
  followersCount: number;
  followingCount: number;
  isFollowing?: boolean;
  isCurrentUser?: boolean;
  isVerifiedMother?: boolean;
  pinnedBadges?: string[];
  isAdmin?: boolean;
  posts: Array<{
    id: string;
    title: string;
    content?: string;
    mediaUrl: string;
    mediaUrls?: string[];
    mediaType?: "image" | "video";
    likesCount: number;
    commentsCount?: number;
    createdAt?: string;
  }>;
}

interface MotherProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: MotherProfileData | null;
  onToggleFollow?: (profileId: string) => void;
  onOpenDM?: (profile: MotherProfileData) => void;
  onUpdateProfile?: (updated: Partial<MotherProfileData>) => void;
}

export const MotherProfileModal: React.FC<MotherProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onToggleFollow,
  onOpenDM,
  onUpdateProfile,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(profile?.name || "");
  const [babyName, setBabyName] = useState(profile?.babyName || "");
  const [babyAge, setBabyAge] = useState(profile?.babyAge || "");
  const [bio, setBio] = useState(profile?.bio || "");
  const [selectedPost, setSelectedPost] = useState<MotherProfileData["posts"][0] | null>(null);

  const isProfileAdmin = profile?.isAdmin || profile?.name?.toLowerCase().includes("admin") || profile?.pinnedBadges?.length === BADGES.length;
  const pinnedIds = isProfileAdmin ? BADGES.map(b => b.id) : (profile?.pinnedBadges || ['pioneer_mother', 'first_recipe', 'master_planner']);
  const showcasedBadges = BADGES.filter(b => pinnedIds.includes(b.id));

  if (!profile) return null;

  const handleSaveEdit = () => {
    const trimmedBio = bio.slice(0, 50);
    try {
      localStorage.setItem("babybites_mother_bio_v1", trimmedBio);
    } catch {}
    if (onUpdateProfile) {
      onUpdateProfile({
        name,
        babyName,
        babyAge,
        bio: trimmedBio,
      });
    }
    setIsEditing(false);
    toast.success("Profile updated successfully! ✨");
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-md w-full rounded-[28px] p-0 overflow-hidden bg-white dark:bg-[#161c18] border border-[#EBE8DF] dark:border-stone-800 text-stone-900 dark:text-stone-100">
          {/* Cover Banner with Back and Close Buttons */}
          <div className="h-28 bg-gradient-to-r from-[#1E5E3A] via-[#2F7E50] to-[#55B37B] relative p-4 flex items-end">
            {/* Top Left: Clear Back Button */}
            <div className="absolute top-3 left-3 flex items-center gap-1.5 z-20">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center gap-1.5 backdrop-blur-xs transition-colors shadow-sm text-xs font-semibold"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            </div>

            {/* Top Right: Actions & Close Button */}
            <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
              {profile.isCurrentUser && !isEditing && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setName(profile.name);
                    setBabyName(profile.babyName);
                    setBabyAge(profile.babyAge);
                    setBio(profile.bio);
                    setIsEditing(true);
                  }}
                  className="rounded-full bg-white/90 hover:bg-white text-forest text-xs h-8 px-3 border-none shadow-sm gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </Button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur-xs transition-colors shadow-sm"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

        {/* Profile Info */}
        <div className="px-5 pt-0 pb-6 -mt-12">
          {/* Avatar & Follow button row */}
          <div className="flex items-end justify-between mb-3">
            <div className="relative">
              <div className="w-20 h-20 rounded-full p-1 bg-white shadow-md flex items-center justify-center overflow-hidden">
                {profile.avatar && !profile.avatar.includes("unsplash.com") ? (
                  <img
                    src={profile.avatar}
                    alt={profile.name}
                    className="w-full h-full rounded-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-[#1E5E3A] to-[#34A853] text-white font-extrabold flex items-center justify-center select-none text-xl shadow-xs">
                    <span>
                      {(profile.name || "M")
                        .replace(/^(Mom of|You \(Mom\)|You)\s*/i, "")
                        .trim()
                        .slice(0, 2)
                        .toUpperCase() || "M"}
                    </span>
                  </div>
                )}
              </div>
              <span className="absolute bottom-1 right-1 w-5 h-5 bg-[#1E5E3A] text-white rounded-full flex items-center justify-center text-[10px] border-2 border-white">
                👶
              </span>
            </div>

            <div className="flex gap-2 mb-1">
              {!profile.isCurrentUser ? (
                <>
                  <Button
                    size="sm"
                    variant={profile.isFollowing ? "outline" : "default"}
                    onClick={() => onToggleFollow && onToggleFollow(profile.name)}
                    className={`rounded-full text-xs h-8 px-4 font-semibold ${
                      profile.isFollowing
                        ? "border-[#EBE8DF] text-gray-700 hover:bg-gray-50"
                        : "bg-[#1E5E3A] hover:bg-[#16472c] text-white"
                    }`}
                  >
                    {profile.isFollowing ? (
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5" /> Following
                      </span>
                    ) : (
                      <span className="flex items-center gap-1.5">
                        <UserPlus className="w-3.5 h-3.5" /> Follow
                      </span>
                    )}
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => {
                      onClose();
                      if (onOpenDM) onOpenDM(profile);
                    }}
                    className="rounded-full bg-[#EAF5EF] hover:bg-[#d6ecde] text-[#1E5E3A] text-xs h-8 px-3 font-semibold gap-1.5 border-none shadow-none"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Message</span>
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {/* Name & Baby badge */}
          {isEditing ? (
            <div className="space-y-3 pt-2">
              <div>
                <label className="text-[11px] font-semibold text-gray-600 block mb-1">Your Name</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-xl border-[#E3DFD3] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Baby's Name</label>
                  <Input
                    value={babyName}
                    onChange={(e) => setBabyName(e.target.value)}
                    className="rounded-xl border-[#E3DFD3] text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-gray-600 block mb-1">Baby's Age</label>
                  <Input
                    value={babyAge}
                    onChange={(e) => setBabyAge(e.target.value)}
                    placeholder="e.g. 8 months"
                    className="rounded-xl border-[#E3DFD3] text-sm"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[11px] font-semibold text-gray-600 dark:text-stone-300 block">
                    Bio (Max 50 characters)
                  </label>
                  <span className={`text-[10px] font-semibold ${bio.length >= 50 ? "text-amber-600" : "text-gray-400"}`}>
                    {bio.length}/50
                  </span>
                </div>
                <Input
                  value={bio}
                  maxLength={50}
                  onChange={(e) => setBio(e.target.value.slice(0, 50))}
                  placeholder="Short bio (e.g. Mom of two, loving BLW!)"
                  className="rounded-xl border-[#E3DFD3] text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setIsEditing(false)}
                  className="rounded-full text-xs"
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveEdit}
                  className="rounded-full bg-[#1E5E3A] hover:bg-[#16472c] text-white text-xs px-4"
                >
                  Save Changes
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-serif text-xl font-bold text-gray-900 dark:text-stone-100">{profile.name}</h3>
                  {(profile.isVerifiedMother !== false) && (
                    <CheckCircle2 className="w-4 h-4 text-sky-500 fill-sky-500 text-white shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-xs text-[#1E5E3A] font-semibold">
                  <Baby className="w-3.5 h-3.5" />
                  <span>
                    Mom of {(profile.babyName || "Baby").replace(/^mom\s+of\s+/i, "").trim() || "Baby"}
                    {profile.babyAge ? ` • ${profile.babyAge}` : ""}
                  </span>
                </div>
                <p className="text-xs text-gray-600 dark:text-stone-300 mt-2 leading-relaxed">
                  {profile.bio ? profile.bio.slice(0, 50) : "Dedicated mom on BabyBites! 🥑🥣"}
                </p>
              </div>

              {/* Stats Bar */}
              {(() => {
                const isEmily = profile.name.toLowerCase().includes("emily") || profile.name.toLowerCase().includes("harter");
                const followersCount = profile.followersCount ?? (isEmily ? 524 : 0);
                const followingCount = profile.followingCount ?? (isEmily ? 12 : (profile.isCurrentUser ? 0 : 0));
                return (
                  <div className="flex items-center justify-around py-3 my-4 bg-[#FAF9F5] dark:bg-stone-800/60 rounded-2xl border border-[#EBE8DF] dark:border-stone-800">
                    <div className="text-center">
                      <span className="block text-sm font-bold text-gray-900 dark:text-stone-100">{profile.posts.length}</span>
                      <span className="text-[11px] text-gray-500 dark:text-stone-400 font-medium">Posts</span>
                    </div>
                    <div className="h-6 w-[1px] bg-gray-200 dark:bg-stone-700" />
                    <div className="text-center">
                      <span className="block text-sm font-bold text-gray-900 dark:text-stone-100">{followersCount}</span>
                      <span className="text-[11px] text-gray-500 dark:text-stone-400 font-medium">Followers</span>
                    </div>
                    <div className="h-6 w-[1px] bg-gray-200 dark:bg-stone-700" />
                    <div className="text-center">
                      <span className="block text-sm font-bold text-gray-900 dark:text-stone-100">{followingCount}</span>
                      <span className="text-[11px] text-gray-500 dark:text-stone-400 font-medium">Following</span>
                    </div>
                  </div>
                );
              })()}

              {/* Showcased Badges / Conquistas em Destaque */}
              {showcasedBadges.length > 0 && (
                <div className="mb-4 p-3 bg-[#FAF9F5] dark:bg-stone-900/60 rounded-2xl border border-[#EBE8DF] dark:border-stone-800">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800 dark:text-stone-200">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      <span>Featured Badges ({showcasedBadges.length})</span>
                    </div>
                    {profile.isCurrentUser && (
                      <Link
                        to="/achievements"
                        onClick={onClose}
                        className="text-[11px] text-[#1E5E3A] dark:text-emerald-400 hover:underline font-semibold flex items-center gap-1"
                      >
                        <span>Manage</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {showcasedBadges.map((badge) => (
                      <div
                        key={badge.id}
                        onClick={() => openBadgeDetail(badge)}
                        className="flex items-center gap-2 p-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200/60 dark:border-stone-700/60 shadow-xs cursor-pointer hover:border-emerald-400 dark:hover:border-emerald-600 hover:scale-[1.02] transition-all"
                        title="Click to view criterion and details"
                      >
                        <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${badge.gradient} flex items-center justify-center text-sm shrink-0`}>
                          {badge.icon}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 dark:text-stone-100 truncate">{badge.name}</p>
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">{badge.tier}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Mother's Posts Grid - Fully Clickable & Visual for Both Photos & Text Posts */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-gray-800 dark:text-stone-200 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-[#1E5E3A]" />
                    Mom's Shared Moments
                  </span>
                </div>

                {profile.posts.length === 0 ? (
                  <div className="text-center py-8 text-gray-400 text-xs">
                    No posts shared yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto no-scrollbar rounded-xl">
                    {profile.posts.map((post) => {
                      const hasMedia = !!post.mediaUrl;
                      const isMultiImage = post.mediaUrls && post.mediaUrls.length > 1;

                      return (
                        <div
                          key={post.id}
                          onClick={() => setSelectedPost(post)}
                          className="relative aspect-square rounded-lg overflow-hidden bg-stone-100 dark:bg-stone-800 group cursor-pointer border border-stone-200/50 dark:border-stone-700/50 hover:opacity-90 active:scale-[0.98] transition-all"
                          title="Click to view post"
                        >
                          {post.mediaType === "video" && hasMedia ? (
                            <div className="w-full h-full relative">
                              <video
                                src={post.mediaUrl}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                                <Film className="w-3 h-3" />
                              </div>
                            </div>
                          ) : hasMedia ? (
                            <div className="w-full h-full relative">
                              <img
                                src={post.mediaUrl}
                                alt={post.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              {isMultiImage && (
                                <div className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center shadow-xs">
                                  <Layers className="w-2.5 h-2.5" />
                                </div>
                              )}
                            </div>
                          ) : (
                            /* Clean, beautiful preview for text-only posts */
                            <div className="w-full h-full p-2 bg-gradient-to-br from-[#FAF8F5] to-[#F1ECE1] dark:from-stone-800 dark:to-stone-900 flex flex-col justify-between">
                              <MessageCircle className="w-3.5 h-3.5 text-[#1E5E3A] dark:text-emerald-400" />
                              <p className="text-[10px] text-stone-700 dark:text-stone-300 line-clamp-3 leading-tight font-serif italic">
                                "{post.content || post.title || "Mom's note"}"
                              </p>
                              <span className="text-[8px] font-bold uppercase tracking-wider text-[#1E5E3A] dark:text-emerald-400">
                                Note
                              </span>
                            </div>
                          )}

                          {/* Hover / Tap Heart Overlay */}
                          <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] font-bold gap-1 pointer-events-none">
                            <Heart className="w-3 h-3 fill-white" />
                            <span>{post.likesCount}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>

    {/* Interactive Post Detail Modal when a post is clicked */}
    <Dialog open={!!selectedPost} onOpenChange={(open) => !open && setSelectedPost(null)}>
      <DialogContent className="max-w-md w-full rounded-[24px] p-0 overflow-hidden bg-white dark:bg-[#161c18] border border-[#EBE8DF] dark:border-stone-800 text-stone-900 dark:text-stone-100 z-50">
        {/* Post Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#F0ECE1] dark:border-stone-800">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              className="w-8 h-8 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-stone-600 dark:text-stone-300 transition-colors"
              aria-label="Back to profile"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2">
              {profile.avatar && !profile.avatar.includes("unsplash.com") ? (
                <img src={profile.avatar} alt={profile.name} className="w-7 h-7 rounded-full object-cover" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#1E5E3A] to-[#34A853] text-white text-[10px] font-bold flex items-center justify-center">
                  {(profile.name || "M").replace(/^(Mom of|You \(Mom\)|You)\s*/i, "").trim().slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs font-bold leading-tight text-stone-900 dark:text-stone-100">{profile.name}</p>
                <p className="text-[10px] text-stone-500 dark:text-stone-400">
                  Mom of {(profile.babyName || "Baby").replace(/^mom\s+of\s+/i, "").trim() || "Baby"}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPost(null)}
            className="w-7 h-7 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-stone-500"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Post Media / Body */}
        <div className="relative bg-stone-50 dark:bg-stone-950">
          {selectedPost?.mediaUrls && selectedPost.mediaUrls.length > 1 ? (
            <PostCarousel images={selectedPost.mediaUrls} postTitle={selectedPost.title} />
          ) : selectedPost?.mediaType === "video" && selectedPost?.mediaUrl ? (
            <video src={selectedPost.mediaUrl} controls autoPlay className="w-full max-h-80 object-cover bg-black" />
          ) : selectedPost?.mediaUrl ? (
            <img src={selectedPost.mediaUrl} alt={selectedPost.title} className="w-full max-h-80 object-cover" />
          ) : (
            /* Text only post rendering */
            <div className="p-6 bg-gradient-to-br from-[#FAF8F5] via-[#FFFDF9] to-[#F5F0E6] dark:from-stone-900 dark:to-stone-950 min-h-[160px] flex flex-col justify-center border-y border-[#EBE8DF] dark:border-stone-800">
              <div className="flex items-center gap-2 mb-2 text-[#1E5E3A] dark:text-emerald-400">
                <MessageCircle className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wider">Mom's Shared Note</span>
              </div>
              <p className="text-sm font-medium text-stone-800 dark:text-stone-100 leading-relaxed italic">
                "{selectedPost?.content || selectedPost?.title}"
              </p>
            </div>
          )}
        </div>

        {/* Details & Stats */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center gap-4 text-xs font-semibold text-stone-700 dark:text-stone-300">
            <span className="flex items-center gap-1.5 text-rose-500">
              <Heart className="w-4 h-4 fill-rose-500" />
              {selectedPost?.likesCount ?? 0} likes
            </span>
            <span className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
              <MessageCircle className="w-4 h-4" />
              {selectedPost?.commentsCount ?? 0} comments
            </span>
          </div>

          {selectedPost?.title && selectedPost.mediaUrl && (
            <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
              {selectedPost.title}
            </p>
          )}

          {selectedPost?.content && selectedPost.mediaUrl && (
            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              {selectedPost.content}
            </p>
          )}

          <div className="pt-2 flex justify-end">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSelectedPost(null)}
              className="rounded-full text-xs h-7 px-3 border-[#EBE8DF]"
            >
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>
  );
};

export default MotherProfileModal;
