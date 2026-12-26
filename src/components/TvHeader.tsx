import React from 'react';
import { RefreshCw } from 'lucide-react';
import { MaldivesFlagSvg, MnsDefaultCrestSvg } from './MaldivesFlagSvg';

interface TvHeaderProps {
  customLogoDataUrl?: string;
  liveTime: string;
  liveDate: string;
  countdownSeconds: number;
}

export const TvHeader: React.FC<TvHeaderProps> = ({
  customLogoDataUrl,
  liveTime,
  liveDate,
  countdownSeconds,
}) => {
  const safeSecs = Math.max(0, countdownSeconds);
  const mm = String(Math.floor(safeSecs / 60)).padStart(2, '0');
  const ss = String(safeSecs % 60).padStart(2, '0');

  return (
    <header className="relative flex-shrink-0 rounded-2xl overflow-hidden shadow-lg border border-[#D21034]/40 border-b-4 border-b-[#007E3A] bg-gradient-to-r from-[#8E0720] via-[#D21034] to-[#A40B27] text-white">
      {/* Subtle Blended Maldives Flag Accent */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.17]"
        style={{
          maskImage:
            'linear-gradient(90deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.92) 48%, rgba(0,0,0,0.22) 100%)',
          WebkitMaskImage:
            'linear-gradient(90deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.92) 48%, rgba(0,0,0,0.22) 100%)',
        }}
        aria-hidden="true"
      >
        <MaldivesFlagSvg />
      </div>

      {/* Subtle Glass Reflection Sheen */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-white/15 via-transparent to-black/15 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6 lg:py-3">
        {/* Left: Crest & Official Title */}
        <div className="flex items-center gap-3.5 lg:gap-4 min-w-0">
          <div className="w-14 h-14 lg:w-[68px] lg:h-[68px] rounded-xl bg-white/95 p-1.5 shadow-md border border-white/75 flex items-center justify-center flex-shrink-0">
            {customLogoDataUrl ? (
              <img
                src={customLogoDataUrl}
                alt="Maldives National Service Crest"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            ) : (
              <MnsDefaultCrestSvg />
            )}
          </div>

          <div className="min-w-0">
            <h1 className="font-display font-extrabold tracking-wide text-lg sm:text-xl lg:text-[1.7rem] xl:text-[2rem] leading-tight text-white drop-shadow-sm truncate">
              MALDIVES NATIONAL SERVICE
            </h1>
          </div>
        </div>

        {/* Center: Official Dhivehi RTL Faruma Motto */}
        <div className="hidden xl:flex items-center justify-center px-5 py-2 rounded-xl bg-black/20 border border-white/20 backdrop-blur-md shrink-0">
          <p
            dir="rtl"
            lang="dv"
            className="font-thaana text-xl 2xl:text-2xl font-bold text-[#FFF3B0] drop-shadow-sm leading-snug"
          >
            ވަތަނަށްޓަކާ ޙިދުމަތުގައި
          </p>
        </div>

        {/* Right: Live Maldives Time (UTC+5) & Auto-Refresh Countdown */}
        <div className="flex items-center gap-3 ml-auto lg:ml-0 shrink-0">
          <div className="xl:hidden hidden sm:block text-right pr-3 border-r border-white/25">
            <p dir="rtl" lang="dv" className="font-thaana text-base font-bold text-[#FFF3B0]">
              ވަތަނަށްޓަކާ ޙިދުމަތުގައި
            </p>
          </div>

          <div className="px-3.5 py-1.5 lg:px-4 lg:py-2 rounded-xl bg-slate-950/45 border border-white/20 backdrop-blur-md text-right shadow-inner">
            <div className="flex items-center justify-end gap-2">
              <span className="font-mono font-bold text-xl lg:text-2xl xl:text-[1.72rem] leading-none tracking-wider tabular-nums text-white">
                {liveTime}
              </span>
              <span className="text-[10px] font-mono font-semibold text-emerald-200">
                UTC+5
              </span>
            </div>
            <div className="text-[11px] lg:text-xs font-medium text-slate-100 mt-0.5 whitespace-nowrap">
              {liveDate}
            </div>
            <div className="flex items-center justify-end gap-1.5 text-[10px] text-[#FFF3B0] font-medium mt-0.5">
              <RefreshCw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>
                Auto-refresh <span className="font-mono tabular-nums">{mm}:{ss}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
