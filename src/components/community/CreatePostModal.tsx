import React, { useState, useRef, useEffect } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  X, ArrowLeft, ArrowRight, Camera, 
  MapPin, Image as ImageIcon, Smartphone,
  MessageCircle, Sparkles, Tag, Check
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

const SUGGESTED_LOCATIONS = [
  "Home Kitchen",
  "Nursery",
  "High Chair Corner",
  "Family Dining Table",
  "Garden Picnic",
  "Grandma's House",
];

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
  const [location, setLocation] = useState<string | null>(null);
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
        location: location || undefined,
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
    setLocation(null);
    setSelectedTopic(null);
    setStep("media");
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="max-w-sm sm:max-w-md w-full p-0 overflow-hidden bg-stone-950 text-white border-0 rounded-[32px] shadow-2xl h-[88vh] max-h-[780px] flex flex-col justify-between">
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

        {/* Top Header with Mode Tabs */}
        <div className="px-4 pt-4 pb-3 flex flex-col gap-3 shrink-0 border-b border-stone-900 bg-stone-950">
          <div className="flex items-center justify-between">
            <button
              onClick={handleClose}
              className="w-8 h-8 rounded-full bg-stone-900 flex items-center justify-center hover:bg-stone-800 transition-colors"
            >
              <X className="w-4 h-4 text-white" />
            </button>

            <div className="flex items-center gap-1 bg-stone-900 p-1 rounded-full border border-stone-800">
              <button
                type="button"
                onClick={() => setPostMode("text")}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                  postMode === "text"
                    ? "bg-[#1E5E3A] text-white shadow-sm"
                    : "text-stone-400 hover:text-white"
                }`}
              >
                💬 Ask Question
              </button>
              <button
                type="button"
                onClick={() => setPostMode("media")}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                  postMode === "media"
                    ? "bg-[#1E5E3A] text-white shadow-sm"
                    : "text-stone-400 hover:text-white"
                }`}
              >
                📷 Photo / Video
              </button>
            </div>

            <div className="w-8" />
          </div>
        </div>

        {/* ================= MODE 1: PURE TEXT / QUESTION POST ================= */}
        {postMode === "text" && (
          <div className="flex-1 flex flex-col justify-between bg-stone-950 text-white overflow-hidden">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Author badge */}
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-emerald-900/60 text-emerald-300 font-bold flex items-center justify-center text-sm border border-emerald-500/30">
                  {currentUser.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white leading-tight">
                    {currentUser.name}
                  </h4>
                  <p className="text-[10px] text-stone-400">
                    Posting to BabyBites Mothers Community
                  </p>
                </div>
              </div>

              {/* Topic chips */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider block">
                  Select Topic (Optional):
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
                            ? "bg-emerald-600 border-emerald-500 text-white font-bold"
                            : "bg-stone-900 border-stone-800 text-stone-300 hover:bg-stone-800"
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text Area */}
              <div className="bg-stone-900/80 rounded-2xl p-3.5 border border-stone-800 space-y-2">
                <Textarea
                  placeholder="Type your question, experience, or weaning doubt here... other mothers will be able to answer, like, and support you!"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  className="w-full bg-transparent border-0 text-white placeholder:text-stone-500 resize-none text-sm p-0 focus-visible:ring-0 min-h-[140px]"
                  autoFocus
                />
              </div>

              {/* Location Tag */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-stone-400 uppercase tracking-wider block">
                  Add Context / Location (Optional):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_LOCATIONS.map((loc) => {
                    const isSelected = location === loc;
                    return (
                      <button
                        key={loc}
                        type="button"
                        onClick={() => setLocation(isSelected ? null : loc)}
                        className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
                          isSelected
                            ? "bg-[#0095F6] border-[#0095F6] text-white font-bold"
                            : "bg-stone-900 border-stone-800 text-stone-400 hover:bg-stone-800"
                        }`}
                      >
                        {loc}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Submit Bar */}
            <div className="shrink-0 px-4 py-3 bg-stone-950 border-t border-stone-900 flex items-center justify-between">
              <span className="text-xs text-stone-400">
                {caption.trim().length > 0 ? `${caption.trim().length} characters` : "Ready to share"}
              </span>

              <Button
                onClick={handleShare}
                disabled={isSubmitting || !caption.trim()}
                className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:bg-stone-800 disabled:text-stone-500 text-white font-bold text-sm px-6 h-10 shadow-lg flex items-center gap-1.5 transition-transform active:scale-95"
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
              <div className="flex-1 flex flex-col justify-between bg-black text-white h-full overflow-hidden">
                <div className="flex-1 flex flex-col items-center justify-center px-6 py-4 overflow-y-auto">
                  {selectedMediaUrl ? (
                    <div className="w-full flex-1 flex flex-col items-center justify-center relative">
                      <div className="relative w-full max-h-[50vh] rounded-2xl overflow-hidden bg-stone-900 border border-stone-800 flex items-center justify-center shadow-lg">
                        {selectedMediaType === "video" ? (
                          <video
                            src={selectedMediaUrl}
                            controls
                            playsInline
                            className="w-full max-h-[48vh] object-contain"
                          />
                        ) : (
                          <img
                            src={selectedMediaUrl}
                            alt="Preview"
                            className="w-full max-h-[48vh] object-contain"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-2 mt-4">
                        <button
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                        >
                          <ImageIcon className="w-4 h-4 text-sky-400" />
                          <span>Change File</span>
                        </button>
                        <button
                          onClick={() => cameraInputRef.current?.click()}
                          className="px-4 py-2 rounded-full bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                        >
                          <Camera className="w-4 h-4 text-emerald-400" />
                          <span>Retake Photo</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full max-w-xs text-center space-y-6">
                      <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-500/20 via-sky-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400">
                        <Smartphone className="w-10 h-10" />
                      </div>

                      <div className="space-y-1.5">
                        <h4 className="text-lg font-bold text-white">
                          Select Photo or Video
                        </h4>
                        <p className="text-xs text-stone-400 leading-relaxed">
                          Choose a photo or video from your device gallery to share your baby's weaning meal.
                        </p>
                      </div>

                      <div className="space-y-3 pt-2">
                        <Button
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full rounded-2xl bg-[#1E5E3A] hover:bg-[#16482c] text-white font-bold h-12 flex items-center justify-center gap-2.5 shadow-lg active:scale-98 transition-all"
                        >
                          <ImageIcon className="w-5 h-5" />
                          <span>Open Gallery</span>
                        </Button>

                        <Button
                          onClick={() => cameraInputRef.current?.click()}
                          variant="outline"
                          className="w-full rounded-2xl border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-200 font-semibold h-12 flex items-center justify-center gap-2.5 active:scale-98 transition-all"
                        >
                          <Camera className="w-5 h-5 text-emerald-400" />
                          <span>Take Photo</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-4 py-3 bg-stone-950 border-t border-stone-900 flex items-center justify-between">
                  <span className="text-xs text-stone-400">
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
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:bg-stone-800 disabled:text-stone-500 text-white font-bold text-sm px-6 h-10 shadow-lg flex items-center gap-1.5 transition-transform active:scale-95"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between bg-black text-white h-full overflow-hidden">
                <div className="px-4 pt-3 pb-2 flex items-center justify-between border-b border-stone-900 shrink-0">
                  <button
                    onClick={() => setStep("media")}
                    className="w-8 h-8 rounded-full bg-stone-900 flex items-center justify-center hover:bg-stone-800 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4 text-white" />
                  </button>
                  <h2 className="text-sm font-bold text-white tracking-wide">
                    Add Caption
                  </h2>
                  <div className="w-8" />
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                  <div className="flex gap-3">
                    {selectedMediaUrl && (
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-stone-900 border border-stone-800 shrink-0 flex items-center justify-center">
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
                        className="w-full bg-transparent border-0 text-white placeholder:text-stone-500 resize-none text-sm p-0 focus-visible:ring-0 min-h-[72px]"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-stone-900">
                    <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-stone-300">
                      <MapPin className="w-4 h-4 text-emerald-400" />
                      <span>Add Location</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SUGGESTED_LOCATIONS.map((loc) => {
                        const isSelected = location === loc;
                        return (
                          <button
                            key={loc}
                            type="button"
                            onClick={() => setLocation(isSelected ? null : loc)}
                            className={`text-[11px] px-3 py-1.5 rounded-full border transition-colors ${
                              isSelected
                                ? "bg-[#0095F6] border-[#0095F6] text-white font-bold"
                                : "bg-stone-900 border-stone-800 text-stone-300 hover:bg-stone-800"
                            }`}
                          >
                            {loc}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 px-4 py-3 bg-stone-950 border-t border-stone-900 flex items-center justify-between">
                  <button
                    onClick={() => setStep("media")}
                    className="text-xs text-stone-400 hover:text-white"
                  >
                    Change photo
                  </button>

                  <Button
                    onClick={handleShare}
                    disabled={isSubmitting}
                    className="rounded-full bg-[#1E5E3A] hover:bg-[#16482c] disabled:bg-stone-800 text-white font-bold text-sm px-6 h-10 shadow-lg flex items-center gap-1.5 transition-transform active:scale-95"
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
