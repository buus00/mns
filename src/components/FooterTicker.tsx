import React from 'react';
import { Clock, Megaphone } from 'lucide-react';
import { EventStatus, NoticeAnnouncement, UpcomingEvent } from '../types';
import { formatEventDate, formatTimeDisplay, getEventStatus } from '../lib/utils';

interface FooterTickerProps {
  announcements: NoticeAnnouncement[];
  events: UpcomingEvent[];
  customMarqueeNote?: string;
  lastSyncedLabel: string;
}

export const FooterTicker: React.FC<FooterTickerProps> = ({
  announcements,
  events,
  customMarqueeNote,
  lastSyncedLabel,
}) => {
  const parts: string[] = [];

  announcements.forEach((item) => {
    parts.push(`${item.title}${item.body ? ` — ${item.body}` : ''}`);
  });

  events
    .map((event) => ({ ...event, status: getEventStatus(event.date) }))
    .filter((event) => event.status !== EventStatus.EXPIRED)
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((event) => {
      const timeText = event.time ? ` at ${formatTimeDisplay(event.time)}` : '';
      parts.push(`[${event.status}] ${event.title} · ${formatEventDate(event.date)}${timeText}`);
    });

  const tickerText =
    parts.length > 0
      ? parts.join('   •   ')
      : customMarqueeNote?.trim() ||
        'Maldives National Service Training School, Lhaviyani Atoll   •   Discipline · Honor · Service to the Nation';

  return (
    <footer className="relative flex-shrink-0 liquid-glass rounded-xl px-3 py-1.5 flex items-center gap-3 overflow-hidden border-t-2 border-t-[#007E3A]/65">
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#D21034] text-white text-[11px] font-bold tracking-wider uppercase flex-shrink-0">
        <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Notice</span>
      </div>

      <div className="flex-1 min-w-0 overflow-hidden relative">
        <div className="marquee-track text-xs lg:text-sm font-medium text-slate-800 whitespace-nowrap">
          <span className="px-6">{tickerText}</span>
          <span className="px-6" aria-hidden="true">
            {tickerText}
          </span>
        </div>
      </div>

      <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-600 pl-3 border-l border-slate-300 flex-shrink-0 tabular-nums">
        <Clock className="w-3.5 h-3.5 text-[#007E3A]" aria-hidden="true" />
        <span>
          Synced <strong className="text-slate-900 font-mono">{lastSyncedLabel}</strong>
        </span>
      </div>
    </footer>
  );
};
