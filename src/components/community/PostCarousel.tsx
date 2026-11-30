import React, { useState, useRef } from "react";
import { ChevronLeft, ChevronRight, Layers, Heart } from "lucide-react";

interface PostCarouselProps {
  images: string[];
  postTitle?: string;
  onDoubleTap?: () => void;
  isHeartPopping?: boolean;
}

export const PostCarousel: React.FC<PostCarouselProps> = ({
  images,
  postTitle = "BabyBites Post",
  onDoubleTap,
  isHeartPopping = false,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);

  const total = images.length;

  if (total === 0) return null;

  const goToPrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
  };

  const goToNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev < total - 1 ? prev + 1 : prev));
  };

  // Touch Swipe Handlers (Mobile)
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
    const threshold = 40; // minimum drag distance in px
    if (diff > threshold) {
      // Swiped left -> Next
      if (currentIndex < total - 1) setCurrentIndex((i) => i + 1);
    } else if (diff < -threshold) {
      // Swiped right -> Prev
      if (currentIndex > 0) setCurrentIndex((i) => i - 1);
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  // Mouse Drag Handlers (Desktop)
  const handleMouseDown = (e: React.MouseEvent) => {
    isDraggingRef.current = true;
    touchStartXRef.current = e.clientX;
    touchEndXRef.current = null;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    touchEndXRef.current = e.clientX;
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (touchStartXRef.current !== null && touchEndXRef.current !== null) {
      const diff = touchStartXRef.current - touchEndXRef.current;
      const threshold = 50;
      if (diff > threshold && currentIndex < total - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (diff < -threshold && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  return (
    <div
      className="relative w-full bg-stone-950/95 dark:bg-black overflow-hidden select-none flex items-center justify-center min-h-[260px] group cursor-grab active:cursor-grabbing"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onDoubleClick={onDoubleTap}
    >
      {/* Active Carousel Image */}
      <img
        src={images[currentIndex]}
        alt={`${postTitle} - photo ${currentIndex + 1} of ${total}`}
        className="w-full max-h-[750px] object-contain block mx-auto transition-transform duration-200 pointer-events-none"
        loading="lazy"
        draggable={false}
      />

      {/* Sequence Counter Pill (Top-Right) */}
      <div className="absolute top-3 right-3 z-20 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-md text-white text-[11px] font-bold tracking-wider flex items-center gap-1.5 shadow-md border border-white/10">
        <Layers className="w-3 h-3 text-emerald-400" />
        <span>
          {currentIndex + 1} / {total}
        </span>
      </div>

      {/* Left Navigation Cursor Button */}
      {currentIndex > 0 && (
        <button
          type="button"
          onClick={goToPrev}
          aria-label="Previous photo"
          className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center transition-all shadow-lg active:scale-90 border border-white/15"
        >
          <ChevronLeft className="w-5 h-5 -ml-0.5" />
        </button>
      )}

      {/* Right Navigation Cursor Button */}
      {currentIndex < total - 1 && (
        <button
          type="button"
          onClick={goToNext}
          aria-label="Next photo"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/55 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center transition-all shadow-lg active:scale-90 border border-white/15"
        >
          <ChevronRight className="w-5 h-5 -mr-0.5" />
        </button>
      )}

      {/* Pagination Dots (Bottom Center) */}
      <div className="absolute bottom-3 inset-x-0 z-20 flex items-center justify-center gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm">
          {images.map((_, idx) => (
            <span
              key={idx}
              className={`rounded-full transition-all duration-200 ${
                idx === currentIndex
                  ? "w-2.5 h-2.5 bg-emerald-400 shadow-xs scale-110"
                  : "w-1.5 h-1.5 bg-white/50"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Blooming Pop Heart on Double Tap */}
      {isHeartPopping && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in duration-300 z-30">
          <Heart className="w-24 h-24 text-white fill-white drop-shadow-2xl scale-125 transition-transform animate-pulse" />
        </div>
      )}
    </div>
  );
};

export default PostCarousel;
