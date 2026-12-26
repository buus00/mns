import React from 'react';
import { Calendar, Clock, FileText } from 'lucide-react';
import { EventStatus, NoticeAnnouncement, UpcomingEvent } from '../types';
import { formatEventDate, formatTimeDisplay, getEventStatus } from '../lib/utils';

interface AnnouncementsColumnProps {
  announcements: NoticeAnnouncement[];
  events: UpcomingEvent[];
}

export const AnnouncementsColumn: React.FC<AnnouncementsColumnProps> = ({
  announcements,
  events,
}) => {
  const activeEvents = events
    .map((event) => ({ ...event, status: getEventStatus(event.date) }))
    .filter((event) => event.status !== EventStatus.EXPIRED)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.time || '23:59').localeCompare(b.time || '23:59');
    });

  return (
    <section
      aria-label="Announcements and Upcoming Events"
      className="lg:col-span-4 liquid-glass rounded-2xl p-4 flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden"
    >
      {/* Top Split: General Announcements (Empty by default for manual entry) */}
      <div className="flex flex-col min-h-0 basis-[42%] shrink-0">
        <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#007E3A]">
          <h2 className="font-display font-bold text-sm lg:text-base xl:text-[1.1rem] tracking-wider uppercase text-slate-900">
            Announcements
          </h2>
          <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
            {announcements.length} Active
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden slim-scroll pt-2.5 flex flex-col gap-2">
          {announcements.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 rounded-xl border border-dashed border-slate-300 bg-white/55 text-slate-500">
              <FileText className="w-6 h-6 text-[#007E3A]/60 mb-1.5" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                No General Announcements
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-[26ch]">
                Press E or open Settings to post notices for display.
              </p>
            </div>
          ) : (
            announcements.slice(0, 4).map((item) => {
              const isPriority = item.tone === 'red';
              return (
                <article
                  key={item.id}
                  className={`animate-panel-in rounded-xl px-3.5 py-2.5 border transition-colors ${
                    isPriority
                      ? 'bg-rose-50/75 border-[#D21034]/35'
                      : 'bg-white/90 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-xs lg:text-sm text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    {isPriority && (
                      <span className="px-1.5 py-0.5 rounded bg-[#D21034] text-white text-[9px] font-bold uppercase tracking-wider shrink-0">
                        Priority
                      </span>
                    )}
                  </div>
                  {item.body && (
                    <p className="text-[11px] lg:text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                      {item.body}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* National Green Section Divider */}
      <div className="my-3 h-px bg-gradient-to-r from-[#007E3A]/55 via-slate-300/70 to-transparent flex-shrink-0" />

      {/* Bottom Split: Upcoming Events */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#D21034]">
          <h2 className="font-display font-bold text-sm lg:text-base xl:text-[1.1rem] tracking-wider uppercase text-slate-900">
            Upcoming Events
          </h2>
          <span className="text-[11px] font-mono font-semibold text-slate-500 tabular-nums">
            {activeEvents.length} Scheduled
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden slim-scroll pt-2.5 flex flex-col gap-2">
          {activeEvents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-4 rounded-xl border border-dashed border-slate-300 bg-white/55 text-slate-500">
              <Calendar className="w-6 h-6 text-[#D21034]/60 mb-1.5" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                No Upcoming Events
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 max-w-[28ch]">
                Events sort chronologically with automatic Today, Tomorrow, and Upcoming labels.
              </p>
            </div>
          ) : (
            activeEvents.slice(0, 5).map((event) => {
              const badgeStyles =
                event.status === EventStatus.TODAY
                  ? 'bg-[#D21034] text-white'
                  : event.status === EventStatus.TOMORROW
                    ? 'bg-[#007E3A] text-white'
                    : 'bg-emerald-50 text-[#005929] border border-[#007E3A]/30';

              const cardSurface =
                event.status === EventStatus.TODAY
                  ? 'bg-rose-50/70 border-[#D21034]/35'
                  : event.status === EventStatus.TOMORROW
                    ? 'bg-emerald-50/60 border-[#007E3A]/30'
                    : 'bg-white/92 border-slate-200';

              return (
                <article
                  key={event.id}
                  className={`animate-panel-in rounded-xl px-3.5 py-2 border ${cardSurface}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-xs lg:text-sm text-slate-900 leading-snug">
                      {event.title}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${badgeStyles}`}
                    >
                      {event.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-600 mt-1 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-[#007E3A]" aria-hidden="true" />
                      {formatEventDate(event.date)}
                    </span>
                    {event.time && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#D21034]" aria-hidden="true" />
                        {formatTimeDisplay(event.time)}
                      </span>
                    )}
                  </div>

                  {event.details && (
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">{event.details}</p>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
