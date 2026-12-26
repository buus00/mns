import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Images } from 'lucide-react';
import { WeeklyPhoto } from '../types';

interface WeeklyPhotosColumnProps {
  photos: WeeklyPhoto[];
  intervalSec: number;
}

export const WeeklyPhotosColumn: React.FC<WeeklyPhotosColumnProps> = ({
  photos,
  intervalSec,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const safeIntervalMs = Math.max(3, Math.min(60, intervalSec || 7)) * 1000;

  useEffect(() => {
    if (currentIndex >= photos.length) {
      setCurrentIndex(0);
    }
  }, [currentIndex, photos.length]);

  useEffect(() => {
    if (photos.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % photos.length);
    }, safeIntervalMs);
    return () => window.clearInterval(timer);
  }, [photos.length, safeIntervalMs, currentIndex]);

  const step = (delta: number) => {
    if (photos.length <= 1) return;
    setCurrentIndex((prev) => (prev + delta + photos.length) % photos.length);
  };

  return (
    <section
      aria-label="Weekly Photos"
      className="lg:col-span-4 liquid-glass rounded-2xl p-4 flex flex-col min-h-[380px] lg:min-h-0 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#007E3A] flex-shrink-0">
        <h2 className="font-display font-bold text-sm lg:text-base xl:text-[1.1rem] tracking-wider uppercase text-slate-900">
          Weekly Highlights
        </h2>
        <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
          {photos.length === 0 ? '0 / 0' : `${currentIndex + 1} / ${photos.length}`}
        </span>
      </div>

      <div className="flex-1 min-h-0 pt-3 flex flex-col">
        {photos.length === 0 ? (
          <div className="flex-1 rounded-2xl bg-slate-900 border border-[#007E3A]/35 flex flex-col items-center justify-center text-center p-6 text-slate-100">
            <div className="w-14 h-14 rounded-full bg-emerald-400/15 border border-emerald-400/40 flex items-center justify-center mb-3">
              <Images className="w-7 h-7 text-emerald-300" aria-hidden="true" />
            </div>
            <h3 className="font-display font-bold text-base lg:text-lg tracking-wider uppercase text-white">
              Weekly Photographs
            </h3>
            <p className="text-xs text-slate-300 mt-1.5 max-w-[30ch] leading-relaxed">
              Upload training activities, parades, and ceremony photos in Settings for automatic slideshow rotation.
            </p>
          </div>
        ) : (
          <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-slate-950 border border-[#007E3A]/30 shadow-inner group">
            {photos.map((photo, index) => {
              const isActive = index === currentIndex;
              return (
                <div
                  key={photo.id}
                  className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                    isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                >
                  {/* Ambient blurred fill ensures both portrait and landscape fit cleanly without stretching */}
                  <img
                    src={photo.dataUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover blur-2xl brightness-[0.42] scale-110"
                  />
                  <img
                    src={photo.dataUrl}
                    alt={photo.caption || photo.weekLabel || 'Weekly training highlight'}
                    referrerPolicy="no-referrer"
                    className="relative z-10 w-full h-full object-contain"
                  />

                  {(photo.weekLabel || photo.caption) && (
                    <div className="absolute inset-x-0 bottom-0 z-20 pt-10 pb-8 px-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                      {photo.weekLabel && (
                        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-300">
                          {photo.weekLabel}
                        </div>
                      )}
                      {photo.caption && (
                        <p className="text-xs lg:text-sm font-medium leading-snug mt-0.5">
                          {photo.caption}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/55 hover:bg-[#D21034] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  aria-label="Next photo"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/55 hover:bg-[#007E3A] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                {/* Slide Dot Indicators */}
                <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
                  {photos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`View photo ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === currentIndex
                          ? 'w-5 bg-white'
                          : 'w-2 bg-white/45 hover:bg-white/80'
                      }`}
                    />
                  ))}
                </div>

                {/* Progress Bar */}
                <div className="absolute bottom-0 inset-x-0 h-1 bg-white/15 z-30 overflow-hidden">
                  <div
                    key={currentIndex}
                    className="h-full bg-gradient-to-r from-[#007E3A] via-emerald-400 to-[#D21034] carousel-progress"
                    style={{ animationDuration: `${safeIntervalMs}ms` }}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
