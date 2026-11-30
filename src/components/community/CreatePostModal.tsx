import React, { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  X, ArrowLeft, ArrowRight, Camera, 
  Image as ImageIcon, Sparkles, MessageCircle, HelpCircle,
  ChevronLeft, ChevronRight, Layers, Plus, Trash2
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { COMMUNITY_LOCAL_POSTS_KEY, savePostToIndexedDB } from "@/services/communityService";
import { compressImageToWebP } from "@/utils/imageCompressor";

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (post: any) => void;
  currentUser?: {
    id: string;
    name: string;
    baby?: string;
    avatar?: string;
  };
  initialMode?: "text" | "media";
}

interface SelectedMediaItem {
  id: string;
  url: string;
  file?: File;
  compressedFile?: File | null;
  type: "image" | "video";
  name: string;
}

const QUICK_TOPICS = [
  "🥣 Weaning Doubt",
  "🥑 Recipe Question",
  "🥦 Food Allergies",
  "💡 Mom Tip",
  "⏰ Feeding Schedule",
  "👶 First Foods",
];

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  currentUser = {
    id: "guest",
    name: "Loving Mom",
    baby: "Mom of Baby",
    avatar: "",
  },
  initialMode = "text",
}) => {
  // Mode: "text" (Ask Question / Text post) or "media" (Photo / Video / Carousel)
  const [postMode, setPostMode] = useState<"text" | "media">(initialMode);
  const [step, setStep] = useState<"media" | "details">("media");
  
  // Carousel Media state
  const [mediaItems, setMediaItems] = useState<SelectedMediaItem[]>([]);
  const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);
  const [isCompressing, setIsCompressing] = useState(false);

  // Drag / swipe state in preview
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);

  // Content fields
  const [caption, setCaption] = useState("");
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPostMode(initialMode || "text");
      setStep("media");
    }
  }, [isOpen, initialMode]);

  const handleDeviceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsCompressing(true);
    const newItems: SelectedMediaItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isVid = file.type.startsWith("video/");
      const itemId = `media-${Date.now()}-${i}`;

      if (isVid) {
        const previewUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (event) => resolve(event.target?.result as string);
          reader.readAsDataURL(file);
        });
        newItems.push({
          id: itemId,
          url: previewUrl,
          file,
          compressedFile: null,
          type: "video",
          name: file.name,
        });
      } else {
        try {
          const result = await compressImageToWebP(file);
          newItems.push({
            id: itemId,
            url: result.dataUrl,
            file,
            compressedFile: result.file,
            type: "image",
            name: file.name,
          });
        } catch (err) {
          console.warn("WebP compression notice:", err);
          const fallbackUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => resolve(event.target?.result as string);
            reader.readAsDataURL(file);
          });
          newItems.push({
            id: itemId,
            url: fallbackUrl,
            file,
            compressedFile: file,
            type: "image",
            name: file.name,
          });
        }
      }
    }

    setIsCompressing(false);

    // Append to sequence preserving exact order
    setMediaItems((prev) => {
      const combined = [...prev, ...newItems];
      if (prev.length === 0 && newItems.length > 1) {
        toast.success(`Selected ${newItems.length} photos for your carousel in order! 📸✨`);
      } else if (prev.length > 0) {
        toast.success(`Added ${newItems.length} photo(s) to carousel! 📸`);
      }
      return combined;
    });

    // Reset file input value so same files can be selected again if needed
    if (e.target) e.target.value = "";
  };

  const removeMediaItem = (idxToRemove: number) => {
    setMediaItems((prev) => {
      const filtered = prev.filter((_, i) => i !== idxToRemove);
      if (activeCarouselIdx >= filtered.length) {
        setActiveCarouselIdx(Math.max(0, filtered.length - 1));
      }
      return filtered;
    });
  };

  // Touch Swipe Handlers for Preview Slider
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
    touchEndXRef.current = null;
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };
  const handleTouchEnd = () => {
    if (touchStartXRef.current === null || touchEndXRef.current === null) return;
    const diff = touchStartXRef.current - touchEndXRef.current;
    const threshold = 40;
    if (diff > threshold && activeCarouselIdx < mediaItems.length - 1) {
      setActiveCarouselIdx((i) => i + 1);
    } else if (diff < -threshold && activeCarouselIdx > 0) {
      setActiveCarouselIdx((i) => i - 1);
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  const handleShare = async () => {
    const trimmedCaption = caption.trim();
    if (mediaItems.length === 0 && !trimmedCaption) {
      toast.error(postMode === "text" ? "Please enter your question or text." : "Please select photo(s) or write a caption.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const newPostId = "post-" + Date.now();
      const finalTitle = trimmedCaption.slice(0, 50) || mediaItems[0]?.name || "BabyBites Post";
      const uploadedImageUrls: string[] = [];

      // 1. Upload each media item in exact selection sequence
      for (let i = 0; i < mediaItems.length; i++) {
        const item = mediaItems[i];
        let finalUrl = item.url;

        if (item.compressedFile && item.type === "image") {
          try {
            const fileName = `post-${Date.now()}-seq${i + 1}.webp`;
            const filePath = `posts/${fileName}`;

            let uploadRes = await supabase.storage
              .from("community_media")
              .upload(filePath, item.compressedFile, {
                contentType: "image/webp",
                cacheControl: "3600",
                upsert: true,
              });

            if (uploadRes.error) {
              uploadRes = await supabase.storage
                .from("avatars")
                .upload(filePath, item.compressedFile, {
                  contentType: "image/webp",
                  cacheControl: "3600",
                  upsert: true,
                });
            }

            if (!uploadRes.error && uploadRes.data?.path) {
              const bucketName = uploadRes.data.fullPath ? uploadRes.data.fullPath.split("/")[0] : "community_media";
              const { data: urlData } = supabase.storage
                .from(bucketName)
                .getPublicUrl(uploadRes.data.path);
              if (urlData?.publicUrl) {
                finalUrl = urlData.publicUrl;
              }
            }
          } catch (uploadErr) {
            console.warn("Storage upload notice:", uploadErr);
          }
        }

        uploadedImageUrls.push(finalUrl);
      }

      // Add selected topic prefix if text question
      let fullContent = trimmedCaption;
      if (selectedTopic && !fullContent.includes(selectedTopic)) {
        fullContent = `${selectedTopic}\n\n${fullContent}`;
      }
      
      const hasMedia = uploadedImageUrls.length > 0;
      const primaryMediaType = mediaItems[0]?.type || "image";

      const newPostObj = {
        id: newPostId,
        user_id: session?.user?.id || currentUser.id,
        author_name: currentUser.name || "Loving Mom",
        author_baby: currentUser.baby || "Mom of Baby",
        author_avatar: (currentUser.avatar && !currentUser.avatar.includes("unsplash.com")) ? currentUser.avatar : "",
        title: finalTitle,
        content: fullContent || "Sharing our latest weaning milestone with the community! ✨",
        media_type: hasMedia ? primaryMediaType : undefined,
        media_url: hasMedia ? uploadedImageUrls[0] : undefined,
        image_urls: uploadedImageUrls,
        video_url: primaryMediaType === "video" ? uploadedImageUrls[0] : undefined,
        likes_count: 0,
        comments_count: 0,
        created_at: new Date().toISOString(),
      };

      // 2. Save in Supabase forum_posts
      try {
        const postInsertPayload: any = {
          title: finalTitle,
          content: newPostObj.content,
          image_urls: newPostObj.image_urls,
          likes_count: 0,
          comments_count: 0,
        };
        if (session?.user?.id) {
          postInsertPayload.user_id = session.user.id;
        }

        const { data: insertedPost } = await supabase
          .from("forum_posts")
          .insert(postInsertPayload)
          .select()
          .maybeSingle();

        if (insertedPost?.id) {
          newPostObj.id = insertedPost.id;
        }
      } catch (dbErr) {
        console.warn("Supabase insert notice:", dbErr);
      }

      // 3. Persist in IndexedDB (Unlimited quota, permanent)
      await savePostToIndexedDB(newPostObj);

      // 4. Persist in localStorage as secondary fast cache
      try {
        const saved = localStorage.getItem(COMMUNITY_LOCAL_POSTS_KEY);
        const existing = saved ? JSON.parse(saved) : [];
        localStorage.setItem(
          COMMUNITY_LOCAL_POSTS_KEY,
          JSON.stringify([newPostObj, ...existing].slice(0, 30))
        );
      } catch (e) {
        console.warn("LocalStorage save notice:", e);
      }

      onPostCreated(newPostObj);
      toast.success(
        mediaItems.length > 1
          ? `Carousel with ${mediaItems.length} photos shared! 📸🎉`
          : postMode === "text"
          ? "Question shared with mothers! 🎉"
          : "Post shared with the BabyBites Community! 🎉"
      );
      handleClose();
    } catch (e) {
      console.error(e);
      toast.error("Could not publish post.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setMediaItems([]);
    setActiveCarouselIdx(0);
    setCaption("");
    setSelectedTopic(null);
    setStep("media");
    onClose();
  };

  const currentMedia = mediaItems[activeCarouselIdx];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent 
        overlayClassName="bg-stone-900/40 backdrop-blur-sm"
        className="[&>button]:hidden max-w-sm sm:max-w-md w-full p-0 overflow-hidden !bg-[#FAF7F0] text-[#2C2720] !border-[#E8E1D3] rounded-[32px] shadow-2xl h-[88vh] max-h-[740px] flex flex-col justify-between"
      >
        {/* Real Device Native File Pickers (Multiple photo support) */}
        <input
          type="file"
          accept="image/*,video/*"
          multiple
          ref={fileInputRef}
          onChange={handleDeviceUpload}
          className="hidden"
        />
        <input
          type="file"
          accept="image/*,video/*"
          capture="environment"
          ref={cameraInputRef}
          onChange={handleDeviceUpload}
          className="hidden"
        />

        {/* Top Header with Mode Tabs and Single Clean Close Button */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between shrink-0 border-b border-[#E8E1D3] bg-[#F5F0E6]">
          {/* Switch tabs: Question vs Photo */}
          <div className="flex items-center gap-1 bg-[#EBE4D8] p-1 rounded-full border border-[#DDD5C7] shadow-inner">
            <button
              type="button"
              onClick={() => setPostMode("text")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                postMode === "text"
                  ? "bg-[#1E5E3A] text-white shadow-sm"
                  : "text-[#5A544B] hover:text-[#2C2720]"
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Ask Question</span>
            </button>
            <button
              type="button"
              onClick={() => setPostMode("media")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                postMode === "media"
                  ? "bg-[#1E5E3A] text-white shadow-sm"
                  : "text-[#5A544B] hover:text-[#2C2720]"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Photo / Carousel</span>
            </button>
          </div>

          {/* Single Close Button */}
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-[#EBE4D8] hover:bg-[#DDD5C7] text-[#5A544B] hover:text-[#2C2720] flex items-center justify-center transition-colors active:scale-95"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ================= MODE 1: PURE TEXT / QUESTION POST ================= */}
        {postMode === "text" && (
          <div className="flex-1 flex flex-col justify-between overflow-hidden bg-[#FAF7F0]">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Author badge */}
              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-[#E8E1D3] shadow-xs">
                <div className="w-10 h-10 rounded-full bg-[#E8F3ED] text-[#1E5E3A] font-bold flex items-center justify-center text-sm border border-emerald-600/20 shadow-xs shrink-0">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#2C2720] leading-tight">
                    {currentUser.name}
                  </h4>
                  <p className="text-xs text-[#7D766C] flex items-center gap-1.5 mt-0.5">
                    <span>Mothers Community</span>
                    <span>•</span>
                    <span className="text-[#1E5E3A] font-semibold bg-[#E8F3ED] px-2 py-0.5 rounded-full text-[10px]">
                      Public
                    </span>
                  </p>
                </div>
              </div>

              {/* Topic chips (Clean & Comprehensible Creme Badges) */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#4A443B] tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#1E5E3A]" />
                  <span>Choose Topic (Optional):</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS.map((topic) => {
                    const isSelected = selectedTopic === topic;
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setSelectedTopic(isSelected ? null : topic)}
                        className={`text-xs px-3.5 py-1.5 rounded-full border transition-all ${
                          isSelected
                            ? "bg-[#1E5E3A] border-[#1E5E3A] text-white font-bold shadow-xs scale-[1.02]"
                            : "bg-white border-[#E8E1D3] text-[#5A544B] hover:bg-[#F5F0E6] hover:border-[#DDD5C7] font-medium"
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text Area (Warm Creme Card with Inviting High Contrast) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#4A443B] tracking-wide">
                  Your Question or Tip:
                </label>
                <div className="bg-white rounded-2xl p-4 border border-[#E8E1D3] shadow-xs focus-within:border-[#1E5E3A] focus-within:ring-2 focus-within:ring-[#1E5E3A]/15 transition-all">
                  <Textarea
                    placeholder="Type your question, experience, or weaning doubt here... other mothers will be able to answer, like, and support you!"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full bg-transparent border-0 text-[#2C2720] placeholder:text-[#9E9689] resize-none text-sm leading-relaxed p-0 focus-visible:ring-0 min-h-[160px]"
                    autoFocus
                  />
                </div>
              </div>

              {/* Helpful community tip */}
              <div className="bg-[#EBF5EF] border border-[#CDE5D6] rounded-2xl p-3.5 flex items-start gap-2.5">
                <HelpCircle className="w-4 h-4 text-[#1E5E3A] shrink-0 mt-0.5" />
                <p className="text-xs text-[#1E5E3A] leading-relaxed font-medium">
                  Mothers in the BabyBites community will see your question in the feed and can reply with advice and support.
                </p>
              </div>
            </div>

            {/* Bottom Submit Bar (Warm Creme) */}
            <div className="shrink-0 px-5 py-3.5 bg-[#F5F0E6] border-t border-[#E8E1D3] flex items-center justify-between">
              <span className="text-xs text-[#7D766C] font-medium">
                {caption.trim().length > 0 ? `${caption.trim().length} characters` : "Ready to share"}
              </span>

              <Button
                onClick={handleShare}
                disabled={isSubmitting || !caption.trim()}
                className="rounded-full bg-[#1E5E3A] hover:bg-[#16482C] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                {isSubmitting ? "Sharing..." : "Post Question 🌸"}
              </Button>
            </div>
          </div>
        )}

        {/* ================= MODE 2: PHOTO / CAROUSEL POST ================= */}
        {postMode === "media" && (
          <>
            {step === "media" ? (
              <div className="flex-1 flex flex-col justify-between bg-[#FAF7F0] h-full overflow-hidden">
                <div className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-4 overflow-y-auto">
                  {mediaItems.length > 0 ? (
                    <div className="w-full flex-1 flex flex-col items-center justify-center relative">
                      {/* Interactive Carousel Preview with Cursor Buttons & Touch Swipe */}
                      <div 
                        className="relative w-full max-h-[44vh] rounded-2xl overflow-hidden bg-white border border-[#E8E1D3] flex items-center justify-center shadow-md select-none group"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                      >
                        {currentMedia?.type === "video" ? (
                          <video
                            src={currentMedia.url}
                            controls
                            playsInline
                            className="w-full max-h-[42vh] object-contain"
                          />
                        ) : (
                          <img
                            src={currentMedia?.url}
                            alt="Preview"
                            className="w-full max-h-[42vh] object-contain"
                          />
                        )}

                        {/* Top Badge: Sequence & Carousel Indicator */}
                        {mediaItems.length > 1 && (
                          <div className="absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-white text-[10px] font-bold flex items-center gap-1 shadow-md border border-white/10">
                            <Layers className="w-3 h-3 text-emerald-400" />
                            <span>
                              {activeCarouselIdx + 1} / {mediaItems.length}
                            </span>
                          </div>
                        )}

                        {/* Left Cursor Button */}
                        {activeCarouselIdx > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCarouselIdx((i) => i - 1);
                            }}
                            className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all shadow-md active:scale-90"
                          >
                            <ChevronLeft className="w-4 h-4 -ml-0.5" />
                          </button>
                        )}

                        {/* Right Cursor Button */}
                        {activeCarouselIdx < mediaItems.length - 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveCarouselIdx((i) => i + 1);
                            }}
                            className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-all shadow-md active:scale-90"
                          >
                            <ChevronRight className="w-4 h-4 -mr-0.5" />
                          </button>
                        )}

                        {/* Bottom Dots Indicator */}
                        {mediaItems.length > 1 && (
                          <div className="absolute bottom-2 inset-x-0 z-20 flex items-center justify-center gap-1.5 pointer-events-none">
                            <div className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-xs">
                              {mediaItems.map((_, idx) => (
                                <span
                                  key={idx}
                                  className={`rounded-full transition-all ${
                                    idx === activeCarouselIdx
                                      ? "w-2 h-2 bg-emerald-400"
                                      : "w-1.5 h-1.5 bg-white/50"
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Sequence Thumbnails Strip & Add More Photos */}
                      <div className="w-full mt-3 flex items-center gap-2 overflow-x-auto py-1 px-0.5 no-scrollbar">
                        {mediaItems.map((item, idx) => (
                          <div
                            key={item.id}
                            onClick={() => setActiveCarouselIdx(idx)}
                            className={`relative shrink-0 w-12 h-12 rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                              idx === activeCarouselIdx
                                ? "border-[#1E5E3A] scale-105 shadow-xs"
                                : "border-[#E8E1D3] opacity-75 hover:opacity-100"
                            }`}
                          >
                            <img
                              src={item.url}
                              alt={`Thumbnail ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {/* Sequence Number Badge */}
                            <span className="absolute bottom-0.5 left-0.5 px-1 rounded-sm bg-black/70 text-[9px] font-bold text-white leading-tight">
                              {idx + 1}
                            </span>
                            {/* Remove button */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeMediaItem(idx);
                              }}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 transition-colors"
                              title="Remove photo"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}

                        {/* Add More Photos button in sequence */}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="shrink-0 w-12 h-12 rounded-xl border-2 border-dashed border-[#DDD5C7] hover:border-[#1E5E3A] bg-white hover:bg-[#F5F0E6] flex flex-col items-center justify-center text-[#5A544B] hover:text-[#1E5E3A] transition-all cursor-pointer"
                          title="Add more photos to carousel"
                        >
                          <Plus className="w-4 h-4" />
                          <span className="text-[8px] font-bold mt-0.5">Add</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-[11px] text-[#7D766C] font-medium">
                          {mediaItems.length > 1
                            ? `Carousel order: Photo 1 to ${mediaItems.length}. Swipe or tap arrows to view.`
                            : "Single photo selected. Tap + Add to make it a carousel!"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full max-w-xs text-center space-y-5 bg-white p-6 rounded-3xl border border-[#E8E1D3] shadow-xs">
                      <div className="w-16 h-16 rounded-2xl bg-[#E8F3ED] border border-emerald-600/20 flex items-center justify-center mx-auto text-[#1E5E3A] shadow-xs">
                        <Layers className="w-8 h-8" />
                      </div>

                      <div className="space-y-1">
                        <h4 className="text-base font-bold text-[#2C2720]">
                          Select Photos or Carousel
                        </h4>
                        <p className="text-xs text-[#7D766C] leading-relaxed">
                          Choose one or multiple photos to create a carousel of your baby's meal in order!
                        </p>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <Button
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full rounded-full bg-[#1E5E3A] hover:bg-[#16482C] text-white font-bold h-11 flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <span>Choose Photos (Multiple)</span>
                        </Button>

                        <Button
                          onClick={() => cameraInputRef.current?.click()}
                          variant="outline"
                          className="w-full rounded-full border-[#E8E1D3] bg-[#FAF7F0] hover:bg-[#F5F0E6] text-[#5A544B] font-semibold h-11 flex items-center justify-center gap-2 active:scale-98 transition-all cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#1E5E3A]" />
                          <span>Take Photo</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-[#F5F0E6] border-t border-[#E8E1D3] flex items-center justify-between">
                  <span className="text-xs text-[#7D766C] font-medium">
                    {mediaItems.length > 0
                      ? `${mediaItems.length} photo${mediaItems.length > 1 ? "s (Carousel)" : ""} selected`
                      : "Select photos to begin"}
                  </span>

                  <Button
                    onClick={() => {
                      if (mediaItems.length === 0) {
                        fileInputRef.current?.click();
                      } else {
                        setStep("details");
                      }
                    }}
                    disabled={mediaItems.length === 0}
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482C] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between bg-[#FAF7F0] h-full overflow-hidden">
                <div className="px-5 pt-3 pb-2 flex items-center justify-between border-b border-[#E8E1D3] bg-[#F5F0E6] shrink-0">
                  <button
                    onClick={() => setStep("media")}
                    className="w-8 h-8 rounded-full bg-[#EBE4D8] hover:bg-[#DDD5C7] text-[#5A544B] flex items-center justify-center transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-sm font-bold text-[#2C2720]">
                    {mediaItems.length > 1 ? `Carousel (${mediaItems.length} photos)` : "Add Caption"}
                  </h2>
                  <div className="w-8" />
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <div className="flex gap-3 bg-white p-3 rounded-2xl border border-[#E8E1D3] shadow-xs">
                    {mediaItems.length > 0 && (
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#FAF7F0] border border-[#E8E1D3] shrink-0 flex items-center justify-center shadow-inner">
                        {currentMedia?.type === "video" ? (
                          <video
                            src={currentMedia.url}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <img
                            src={currentMedia?.url}
                            alt="Preview"
                            className="w-full h-full object-contain"
                          />
                        )}
                        {mediaItems.length > 1 && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/70 text-[9px] font-bold text-white flex items-center gap-0.5">
                            <Layers className="w-2.5 h-2.5 text-emerald-400" />
                            {mediaItems.length}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex-1">
                      <Textarea
                        placeholder="Write a caption... share how your baby liked this meal or share a quick tip!"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        className="w-full bg-transparent border-0 text-[#2C2720] placeholder:text-[#9E9689] resize-none text-sm p-0 focus-visible:ring-0 min-h-[76px]"
                        autoFocus
                      />
                    </div>
                  </div>

                  {/* Carousel summary in details step */}
                  {mediaItems.length > 1 && (
                    <div className="bg-white p-3 rounded-2xl border border-[#E8E1D3] space-y-2">
                      <p className="text-xs font-bold text-[#4A443B] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#1E5E3A]" />
                        <span>Carousel Sequence ({mediaItems.length} photos in order):</span>
                      </p>
                      <div className="flex items-center gap-2 overflow-x-auto py-1 no-scrollbar">
                        {mediaItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="relative shrink-0 w-14 h-14 rounded-lg overflow-hidden border border-[#E8E1D3]"
                          >
                            <img src={item.url} alt={`Seq ${idx + 1}`} className="w-full h-full object-cover" />
                            <span className="absolute bottom-0.5 left-0.5 px-1 rounded-sm bg-black/70 text-[9px] font-bold text-white">
                              #{idx + 1}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-[#F5F0E6] border-t border-[#E8E1D3] flex items-center justify-between">
                  <button
                    onClick={() => setStep("media")}
                    className="text-xs font-semibold text-[#7D766C] hover:text-[#2C2720]"
                  >
                    Edit photos
                  </button>

                  <Button
                    onClick={handleShare}
                    disabled={isSubmitting}
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482C] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
                  >
                    {isSubmitting ? "Sharing..." : mediaItems.length > 1 ? "Share Carousel 📸" : "Share Post 🌸"}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreatePostModal;
