import React, { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  X, ArrowLeft, ArrowRight, Camera, 
  Image as ImageIcon, Sparkles, MessageCircle, Heart, HelpCircle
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
  // Mode: "text" (Ask Question / Text post) or "media" (Photo / Video)
  const [postMode, setPostMode] = useState<"text" | "media">(initialMode);
  const [step, setStep] = useState<"media" | "details">("media");
  
  // Media state
  const [selectedMediaUrl, setSelectedMediaUrl] = useState<string | null>(null);
  const [selectedMediaType, setSelectedMediaType] = useState<"image" | "video">("image");
  const [selectedItemTitle, setSelectedItemTitle] = useState<string>("");
  const [compressedWebPFile, setCompressedWebPFile] = useState<File | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);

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
    const file = e.target.files?.[0];
    if (!file) return;

    const isVid = file.type.startsWith("video/");
    setSelectedMediaType(isVid ? "video" : "image");
    setSelectedItemTitle(file.name);

    if (isVid) {
      setCompressedWebPFile(null);
      const reader = new FileReader();
      reader.onload = (event) => {
        setSelectedMediaUrl(event.target?.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setIsCompressing(true);
      try {
        const result = await compressImageToWebP(file);
        setCompressedWebPFile(result.file);
        setSelectedMediaUrl(result.dataUrl);
        const originalKb = Math.round(result.originalSizeBytes / 1024);
        const newKb = Math.round(result.compressedSizeBytes / 1024);
        toast.success(`Photo optimized (${originalKb} KB → ${newKb} KB)! ⚡`);
      } catch (err) {
        console.warn("WebP compression notice:", err);
        const reader = new FileReader();
        reader.onload = (event) => {
          setSelectedMediaUrl(event.target?.result as string);
        };
        reader.readAsDataURL(file);
      } finally {
        setIsCompressing(false);
      }
    }
  };

  const handleShare = async () => {
    const trimmedCaption = caption.trim();
    if (!selectedMediaUrl && !trimmedCaption) {
      toast.error(postMode === "text" ? "Please enter your question or text." : "Please select a photo/video or write a caption.");
      return;
    }

    setIsSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      const newPostId = "post-" + Date.now();
      const finalTitle = trimmedCaption.slice(0, 50) || selectedItemTitle || "BabyBites Question";
      let finalImageUrl = selectedMediaUrl;

      // 1. If we have a compressed WebP file, upload to Supabase Storage
      if (compressedWebPFile && selectedMediaType === "image") {
        try {
          const fileName = `post-${Date.now()}.webp`;
          const filePath = `posts/${fileName}`;

          let uploadRes = await supabase.storage
            .from("community_media")
            .upload(filePath, compressedWebPFile, {
              contentType: "image/webp",
              cacheControl: "3600",
              upsert: true,
            });

          if (uploadRes.error) {
            uploadRes = await supabase.storage
              .from("avatars")
              .upload(filePath, compressedWebPFile, {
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
              finalImageUrl = urlData.publicUrl;
            }
          }
        } catch (uploadErr) {
          console.warn("Storage upload notice:", uploadErr);
        }
      }

      // Add selected topic prefix if text question
      let fullContent = trimmedCaption;
      if (selectedTopic && !fullContent.includes(selectedTopic)) {
        fullContent = `${selectedTopic}\n\n${fullContent}`;
      }
      
      const hasMedia = Boolean(finalImageUrl);

      const newPostObj = {
        id: newPostId,
        user_id: session?.user?.id || currentUser.id,
        author_name: currentUser.name || "Loving Mom",
        author_baby: currentUser.baby || "Mom of Baby",
        author_avatar: (currentUser.avatar && !currentUser.avatar.includes("unsplash.com")) ? currentUser.avatar : "",
        title: finalTitle,
        content: fullContent || "Sharing our latest weaning milestone with the community! ✨",
        media_type: hasMedia ? selectedMediaType : undefined,
        media_url: finalImageUrl || undefined,
        image_urls: finalImageUrl && selectedMediaType === "image" ? [finalImageUrl] : [],
        video_url: finalImageUrl && selectedMediaType === "video" ? finalImageUrl : undefined,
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
      toast.success(postMode === "text" ? "Question shared with mothers! 🎉" : "Post shared with the BabyBites Community! 🎉");
      handleClose();
    } catch (e) {
      console.error(e);
      toast.error("Could not publish post.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSelectedMediaUrl(null);
    setCompressedWebPFile(null);
    setCaption("");
    setSelectedTopic(null);
    setStep("media");
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="[&>button]:hidden max-w-sm sm:max-w-md w-full p-0 overflow-hidden bg-[#FAF9F5] text-stone-900 border border-stone-200/80 rounded-[28px] shadow-2xl h-[88vh] max-h-[720px] flex flex-col justify-between">
        {/* Real Device Native File Pickers */}
        <input
          type="file"
          accept="image/*,video/*"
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
        <div className="px-5 pt-4 pb-3 flex items-center justify-between shrink-0 border-b border-stone-200/70 bg-white">
          {/* Switch tabs: Question vs Photo */}
          <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-full border border-stone-200/60 shadow-inner">
            <button
              type="button"
              onClick={() => setPostMode("text")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 ${
                postMode === "text"
                  ? "bg-[#1E5E3A] text-white shadow-sm"
                  : "text-stone-600 hover:text-stone-900"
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
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Photo / Video</span>
            </button>
          </div>

          {/* Single Close Button */}
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-colors active:scale-95"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ================= MODE 1: PURE TEXT / QUESTION POST ================= */}
        {postMode === "text" && (
          <div className="flex-1 flex flex-col justify-between overflow-hidden bg-[#FAF9F5]">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Author badge */}
              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl border border-stone-200/70 shadow-sm">
                <div className="w-10 h-10 rounded-full bg-[#E8F3ED] text-[#1E5E3A] font-bold flex items-center justify-center text-sm border border-emerald-600/20 shadow-sm shrink-0">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-stone-900 leading-tight">
                    {currentUser.name}
                  </h4>
                  <p className="text-xs text-stone-500 flex items-center gap-1 mt-0.5">
                    <span>BabyBites Mothers Community</span>
                    <span>•</span>
                    <span className="text-[#1E5E3A] font-semibold">Public</span>
                  </p>
                </div>
              </div>

              {/* Topic chips (Clean & Comprehensible) */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-stone-700 tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#1E5E3A]" />
                  <span>Topic (Optional):</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS.map((topic) => {
                    const isSelected = selectedTopic === topic;
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setSelectedTopic(isSelected ? null : topic)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                          isSelected
                            ? "bg-[#1E5E3A] border-[#1E5E3A] text-white font-bold shadow-sm scale-[1.02]"
                            : "bg-white border-stone-200 text-stone-700 hover:bg-stone-50 hover:border-stone-300 font-medium"
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text Area (Inviting, Light & High Contrast) */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-stone-700 tracking-wide">
                  Your Question or Experience:
                </label>
                <div className="bg-white rounded-2xl p-3.5 border border-stone-200/80 shadow-sm focus-within:border-[#1E5E3A] focus-within:ring-2 focus-within:ring-[#1E5E3A]/10 transition-all">
                  <Textarea
                    placeholder="Type your question, experience, or weaning doubt here... other mothers will be able to answer, like, and support you!"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    className="w-full bg-transparent border-0 text-stone-900 placeholder:text-stone-400 resize-none text-sm leading-relaxed p-0 focus-visible:ring-0 min-h-[160px]"
                    autoFocus
                  />
                </div>
              </div>

              {/* Helpful community tip */}
              <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-xl p-3 flex items-start gap-2.5">
                <HelpCircle className="w-4 h-4 text-[#1E5E3A] shrink-0 mt-0.5" />
                <p className="text-xs text-[#1E5E3A]/90 leading-relaxed font-medium">
                  Mothers in the community will see your question and reply with helpful tips and encouragement.
                </p>
              </div>
            </div>

            {/* Bottom Submit Bar */}
            <div className="shrink-0 px-5 py-3.5 bg-white border-t border-stone-200/80 flex items-center justify-between">
              <span className="text-xs text-stone-500 font-medium">
                {caption.trim().length > 0 ? `${caption.trim().length} characters` : "Write something to post"}
              </span>

              <Button
                onClick={handleShare}
                disabled={isSubmitting || !caption.trim()}
                className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
              >
                {isSubmitting ? "Sharing..." : "Post Question 🎉"}
              </Button>
            </div>
          </div>
        )}

        {/* ================= MODE 2: PHOTO / VIDEO POST ================= */}
        {postMode === "media" && (
          <>
            {step === "media" ? (
              <div className="flex-1 flex flex-col justify-between bg-[#FAF9F5] h-full overflow-hidden">
                <div className="flex-1 flex flex-col items-center justify-center px-6 py-4 overflow-y-auto">
                  {selectedMediaUrl ? (
                    <div className="w-full flex-1 flex flex-col items-center justify-center relative">
                      <div className="relative w-full max-h-[46vh] rounded-2xl overflow-hidden bg-white border border-stone-200/80 flex items-center justify-center shadow-md">
                        {selectedMediaType === "video" ? (
                          <video
                            src={selectedMediaUrl}
                            controls
                            playsInline
                            className="w-full max-h-[44vh] object-contain"
                          />
                        ) : (
                          <img
                            src={selectedMediaUrl}
                            alt="Preview"
                            className="w-full max-h-[44vh] object-contain"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-4">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 rounded-full bg-white hover:bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1.5 transition-colors shadow-sm"
                        >
                          <ImageIcon className="w-4 h-4 text-[#1E5E3A]" />
                          <span>Change File</span>
                        </button>
                        <button
                          onClick={() => cameraInputRef.current?.click()}
                          className="px-4 py-2 rounded-full bg-white hover:bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 flex items-center gap-1.5 transition-colors shadow-sm"
                        >
                          <Camera className="w-4 h-4 text-[#1E5E3A]" />
                          <span>Retake Photo</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full max-w-xs text-center space-y-5 bg-white p-6 rounded-3xl border border-stone-200/80 shadow-sm">
                      <div className="w-16 h-16 rounded-2xl bg-[#E8F3ED] border border-emerald-600/20 flex items-center justify-center mx-auto text-[#1E5E3A] shadow-sm">
                        <Camera className="w-8 h-8" />
                      </div>

                      <div className="space-y-1">
                        <h4 className="text-base font-bold text-stone-900">
                          Select Photo or Video
                        </h4>
                        <p className="text-xs text-stone-500 leading-relaxed">
                          Share your baby's weaning meal or food milestone with other mothers.
                        </p>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <Button
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full rounded-full bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold h-11 flex items-center justify-center gap-2 shadow-md active:scale-98 transition-all cursor-pointer"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <span>Open Gallery</span>
                        </Button>

                        <Button
                          onClick={() => cameraInputRef.current?.click()}
                          variant="outline"
                          className="w-full rounded-full border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold h-11 flex items-center justify-center gap-2 active:scale-98 transition-all cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#1E5E3A]" />
                          <span>Take Photo</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-white border-t border-stone-200/80 flex items-center justify-between">
                  <span className="text-xs text-stone-500 font-medium">
                    {selectedMediaUrl ? "Media selected" : "Select a photo or video"}
                  </span>

                  <Button
                    onClick={() => {
                      if (!selectedMediaUrl) {
                        fileInputRef.current?.click();
                      } else {
                        setStep("details");
                      }
                    }}
                    disabled={!selectedMediaUrl}
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between bg-[#FAF9F5] h-full overflow-hidden">
                <div className="px-5 pt-3 pb-2 flex items-center justify-between border-b border-stone-200/70 bg-white shrink-0">
                  <button
                    onClick={() => setStep("media")}
                    className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <h2 className="text-sm font-bold text-stone-800">
                    Add Caption
                  </h2>
                  <div className="w-8" />
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  <div className="flex gap-3 bg-white p-3 rounded-2xl border border-stone-200/70 shadow-sm">
                    {selectedMediaUrl && (
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 shrink-0 flex items-center justify-center shadow-inner">
                        {selectedMediaType === "video" ? (
                          <video
                            src={selectedMediaUrl}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <img
                            src={selectedMediaUrl}
                            alt="Preview"
                            className="w-full h-full object-contain"
                          />
                        )}
                      </div>
                    )}
                    <div className="flex-1">
                      <Textarea
                        placeholder="Write a caption... share how your baby liked this meal or share a quick tip!"
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        className="w-full bg-transparent border-0 text-stone-900 placeholder:text-stone-400 resize-none text-sm p-0 focus-visible:ring-0 min-h-[76px]"
                      />
                    </div>
                  </div>
                </div>

                <div className="shrink-0 px-5 py-3.5 bg-white border-t border-stone-200/80 flex items-center justify-between">
                  <button
                    onClick={() => setStep("media")}
                    className="text-xs font-semibold text-stone-500 hover:text-stone-800"
                  >
                    Change photo
                  </button>

                  <Button
                    onClick={handleShare}
                    disabled={isSubmitting}
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:opacity-40 text-white font-bold text-sm px-6 h-10 shadow-md flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
                  >
                    {isSubmitting ? "Sharing..." : "Share Post 🎉"}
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
