import React, { useEffect, useMemo, useState } from 'react';
import { Award, User } from 'lucide-react';
import { SoldierAward, SoldierCategory } from '../types';
import { formatAwardMonth } from '../lib/utils';

interface SoldierOfMonthColumnProps {
  soldiers: SoldierAward[];
}

export const SoldierOfMonthColumn: React.FC<SoldierOfMonthColumnProps> = ({ soldiers }) => {
  const ordered = useMemo(() => {
    const nco = soldiers.filter((s) => s.category === SoldierCategory.NCO);
    const priv = soldiers.filter((s) => s.category === SoldierCategory.PRIVATE);
    const others = soldiers.filter(
      (s) => s.category !== SoldierCategory.NCO && s.category !== SoldierCategory.PRIVATE,
    );
    return [...nco, ...priv, ...others];
  }, [soldiers]);

  const totalPages = Math.max(1, Math.ceil(ordered.length / 2));
  const [pageIndex, setPageIndex] = useState(0);

  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(0);
    }
  }, [pageIndex, totalPages]);

  useEffect(() => {
    if (totalPages <= 1) return;
    const timer = window.setInterval(() => {
      setPageIndex((prev) => (prev + 1) % totalPages);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [totalPages]);

  const pageItems = ordered.slice(pageIndex * 2, pageIndex * 2 + 2);

  return (
    <section
      aria-label="Soldier of the Month"
      className="lg:col-span-4 liquid-glass rounded-2xl p-4 flex flex-col min-h-[440px] lg:min-h-0 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#007E3A] flex-shrink-0">
        <h2 className="font-display font-bold text-sm lg:text-base xl:text-[1.1rem] tracking-wider uppercase text-slate-900">
          Soldier of the Month
        </h2>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          {totalPages > 1 && (
            <span className="font-mono text-amber-800 tabular-nums">
              {pageIndex + 1}/{totalPages}
            </span>
          )}
          <span className="text-[#9A7212] uppercase tracking-wider">Honor Roll</span>
        </div>
      </div>

      <div className="flex-1 min-h-0 pt-3 flex flex-col">
        {ordered.length === 0 ? (
          <div className="flex-1 liquid-glass-award rounded-2xl flex flex-col items-center justify-center text-center p-6 text-slate-100">
            <div className="w-14 h-14 rounded-full bg-amber-300/15 border border-[#D4AF37]/50 flex items-center justify-center mb-3">
              <Award className="w-7 h-7 text-[#FFF3B0]" aria-hidden="true" />
            </div>
            <h3 className="font-display font-bold text-base lg:text-lg tracking-wider text-[#FFF3B0] uppercase">
              Honor Roll Pending
            </h3>
            <p className="text-xs text-slate-300 mt-1.5 max-w-[30ch] leading-relaxed">
              Add NCO of the Month, Private of the Month, and additional outstanding soldiers in Settings.
            </p>
          </div>
        ) : (
          <div
            key={pageIndex}
            className={`flex-1 min-h-0 grid gap-3 ${
              pageItems.length === 1 ? 'grid-cols-1 max-w-[270px] mx-auto w-full' : 'grid-cols-2'
            }`}
          >
            {pageItems.map((soldier) => (
              <article
                key={soldier.id}
                className="animate-panel-in liquid-glass-award rounded-2xl p-3 flex flex-col items-center justify-between text-center overflow-hidden"
              >
                <div className="w-full py-1.5 px-2 rounded-lg bg-gradient-to-r from-[#9A7212] via-[#FFF3B0] to-[#9A7212] text-slate-950 font-display font-extrabold text-[10px] lg:text-[11px] tracking-wider uppercase shadow">
                  {soldier.awardTitle || soldier.category}
                </div>

                {/* Ornate Gold Frame with Shimmer Sweep */}
                <div className="gold-frame w-[80%] max-w-[190px] aspect-[4/4.7] my-2.5 shrink">
                  <div className="w-full h-full rounded-[10px] overflow-hidden bg-slate-900 flex items-center justify-center">
                    {soldier.photoDataUrl ? (
                      <img
                        src={soldier.photoDataUrl}
                        alt={`${soldier.rank} ${soldier.fullName}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <User className="w-16 h-16 text-slate-600" aria-hidden="true" />
                    )}
                  </div>
                </div>

                <div className="w-full">
                  <div className="text-[11px] lg:text-xs font-semibold uppercase tracking-[0.12em] text-[#FFF3B0]">
                    {soldier.rank}
                  </div>
                  <div className="font-display font-bold text-sm lg:text-base xl:text-lg text-white leading-tight mt-0.5 truncate">
                    {soldier.fullName}
                  </div>
                  <div className="text-[10px] lg:text-[11px] text-slate-300 mt-0.5 tabular-nums">
                    {formatAwardMonth(soldier.awardMonth)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
