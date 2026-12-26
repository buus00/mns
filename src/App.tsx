import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Maximize, Minimize, Settings } from 'lucide-react';
import {
  AdminRecord,
  BoardMeta,
  CloudSyncStatus,
  NoticeAnnouncement,
  ROOT_ADMIN_EMAIL,
  SoldierAward,
  UpcomingEvent,
  WeeklyPhoto,
} from './types';
import { auth, db, googleProvider, testFirestoreConnection } from './lib/firebase';
import { fetchGoogleSheetsCsv, formatLiveClock, formatSyncClock } from './lib/utils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MaldivesFlagSvg } from './components/MaldivesFlagSvg';
import { TvHeader } from './components/TvHeader';
import { AnnouncementsColumn } from './components/AnnouncementsColumn';
import { SoldierOfMonthColumn } from './components/SoldierOfMonthColumn';
import { WeeklyPhotosColumn } from './components/WeeklyPhotosColumn';
import { FooterTicker } from './components/FooterTicker';
import { AdminModal } from './components/AdminModal';

const DEFAULT_BOARD_META: BoardMeta = {
  carouselIntervalSec: 7,
  autoRefreshMinutes: 5,
  sheetsCsvUrl: '',
  marqueeNote: '',
  customLogoDataUrl: '',
};

interface ToastState {
  message: string;
  isError: boolean;
}

function NoticeBoardApp() {
  const [boardMeta, setBoardMeta] = useState<BoardMeta>(DEFAULT_BOARD_META);
  const [announcements, setAnnouncements] = useState<NoticeAnnouncement[]>([]);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [soldiers, setSoldiers] = useState<SoldierAward[]>([]);
  const [photos, setPhotos] = useState<WeeklyPhoto[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);

  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [clock, setClock] = useState(() => formatLiveClock());
  const [countdownSeconds, setCountdownSeconds] = useState(300);

  const [modalOpen, setModalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);
  const sheetsUrlRef = useRef('');
  const refreshMinutesRef = useRef(5);

  const isRootAdmin = Boolean(
    user?.emailVerified && user.email?.toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase(),
  );

  const notify = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep refs updated for countdown callback
  useEffect(() => {
    sheetsUrlRef.current = boardMeta.sheetsCsvUrl || '';
    refreshMinutesRef.current = Math.max(1, boardMeta.autoRefreshMinutes || 5);
  }, [boardMeta.sheetsCsvUrl, boardMeta.autoRefreshMinutes]);

  // Startup Firestore connectivity check
  useEffect(() => {
    testFirestoreConnection().then((ok) => {
      if (!ok) setSyncStatus('offline');
    });
  }, []);

  // Auth listener + role check against /admins/{uid}
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser || !currentUser.emailVerified) {
        setIsAuthorizedAdmin(false);
        return;
      }
      if (currentUser.email?.toLowerCase() === ROOT_ADMIN_EMAIL.toLowerCase()) {
        setIsAuthorizedAdmin(true);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'admins', currentUser.uid));
        setIsAuthorizedAdmin(snap.exists());
      } catch {
        setIsAuthorizedAdmin(false);
      }
    });
    return unsub;
  }, []);

  // Load admins registry only for verified root admin
  useEffect(() => {
    if (!isRootAdmin) {
      setAdmins([]);
      return;
    }
    const q = query(collection(db, 'admins'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setAdmins(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminRecord, 'id'>),
          })),
        );
      },
      (err) => {
        console.warn('Admins listener error:', err.message);
      },
    );
    return unsub;
  }, [isRootAdmin]);

  // Real-time Firestore onSnapshot listeners with automatic exponential-backoff reconnection
  const [listenerGeneration, setListenerGeneration] = useState(0);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    const delayMs = Math.min(30000, 1000 * Math.pow(2, reconnectAttemptRef.current));
    reconnectAttemptRef.current += 1;
    setSyncStatus('reconnecting');
    reconnectTimerRef.current = window.setTimeout(() => {
      setListenerGeneration((g) => g + 1);
    }, delayMs);
  }, []);

  useEffect(() => {
    const markLive = () => {
      reconnectAttemptRef.current = 0;
      setSyncStatus('live');
      setLastSyncedAt(new Date());
    };

    const handleSnapError = (err: Error) => {
      console.error('Firestore live sync interrupted:', err.message);
      scheduleReconnect();
    };

    const unsubMeta = onSnapshot(
      doc(db, 'board_meta', 'main'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<BoardMeta>;
          setBoardMeta({ ...DEFAULT_BOARD_META, ...data });
        }
        markLive();
      },
      handleSnapError,
    );

    const unsubAnnouncements = onSnapshot(
      query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        setAnnouncements(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NoticeAnnouncement, 'id'>),
          })),
        );
        markLive();
      },
      handleSnapError,
    );

    const unsubEvents = onSnapshot(
      query(collection(db, 'events'), orderBy('date', 'asc'), limit(60)),
      (snap) => {
        setEvents(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UpcomingEvent, 'id'>),
          })),
        );
        markLive();
      },
      handleSnapError,
    );

    const unsubSoldiers = onSnapshot(
      query(collection(db, 'soldiers'), orderBy('updatedAt', 'desc'), limit(40)),
      (snap) => {
        setSoldiers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SoldierAward, 'id'>),
          })),
        );
        markLive();
      },
      handleSnapError,
    );

    const unsubPhotos = onSnapshot(
      query(collection(db, 'weekly_photos'), orderBy('sortOrder', 'asc'), limit(40)),
      (snap) => {
        setPhotos(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WeeklyPhoto, 'id'>),
          })),
        );
        markLive();
      },
      handleSnapError,
    );

    return () => {
      unsubMeta();
      unsubAnnouncements();
      unsubEvents();
      unsubSoldiers();
      unsubPhotos();
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
    };
  }, [listenerGeneration, scheduleReconnect]);

  // Network online/offline recovery
  useEffect(() => {
    const onOnline = () => {
      reconnectAttemptRef.current = 0;
      setSyncStatus('connecting');
      setListenerGeneration((g) => g + 1);
    };
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Live Maldives clock (UTC+5) & Auto-refresh countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatLiveClock());
      setCountdownSeconds((prev) => {
        if (prev <= 1) {
          // Cache-busted background check if a Google Sheets CSV URL is configured
          if (sheetsUrlRef.current) {
            fetchGoogleSheetsCsv(sheetsUrlRef.current).catch(() => {
              // Silent background refresh
            });
          }
          setLastSyncedAt(new Date());
          return refreshMinutesRef.current * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Fullscreen state tracker
  useEffect(() => {
    const handleFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFs);
    return () => document.removeEventListener('fullscreenchange', handleFs);
  }, []);

  // Keyboard shortcuts: E toggles Settings modal, Escape closes modal
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape' && modalOpen) {
        setModalOpen(false);
        return;
      }
      if (!isTyping && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        setModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalOpen]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      notify('Fullscreen mode is blocked by the browser environment.', true);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in successfully.');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Google sign-in failed.', true);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    notify('Signed out of administrator session.');
  };

  const lastSyncedLabel = formatSyncClock(lastSyncedAt);
  const statusBadgeText =
    syncStatus === 'live'
      ? 'Live'
      : syncStatus === 'reconnecting'
        ? 'Reconnecting'
        : syncStatus === 'offline'
          ? 'Offline'
          : 'Syncing';

  const statusDotClass =
    syncStatus === 'live'
      ? 'bg-[#007E3A]'
      : syncStatus === 'offline' || syncStatus === 'error'
        ? 'bg-[#D21034]'
        : 'bg-amber-500';

  return (
    <div className="relative min-h-screen lg:h-screen lg:overflow-hidden bg-white text-slate-900">
      {/* Subtle Faded Maldives Flag Watermark */}
      <div className="fixed inset-0 pointer-events-none z-0 opacity-[0.04]" aria-hidden="true">
        <MaldivesFlagSvg />
      </div>

      {/* Main 16:9 TV Kiosk Container */}
      <div className="relative z-10 flex flex-col min-h-screen lg:h-screen px-3 py-2.5 lg:px-5 lg:py-3 gap-2.5 lg:gap-3">
        <TvHeader
          customLogoDataUrl={boardMeta.customLogoDataUrl}
          liveTime={clock.time}
          liveDate={clock.date}
          countdownSeconds={countdownSeconds}
        />

        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4">
          <AnnouncementsColumn announcements={announcements} events={events} />
          <SoldierOfMonthColumn soldiers={soldiers} />
          <WeeklyPhotosColumn photos={photos} intervalSec={boardMeta.carouselIntervalSec} />
        </main>

        <FooterTicker
          announcements={announcements}
          events={events}
          customMarqueeNote={boardMeta.marqueeNote}
          lastSyncedLabel={lastSyncedLabel}
        />
      </div>

      {/* Subtle Bottom-Left Cloud Status Badge */}
      <div
        className="fixed left-3 bottom-12 lg:bottom-2.5 z-30 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/88 backdrop-blur-md border border-slate-200 shadow-sm text-[10px] font-semibold text-slate-700 opacity-80 hover:opacity-100 transition-opacity"
        title="Firestore Real-Time Sync Status"
      >
        <span className={`w-2 h-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
        <span className="font-mono font-bold text-slate-900">mns-notice-board</span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span>{statusBadgeText}</span>
      </div>

      {/* Floating Bottom-Right Fullscreen & Settings (E) Controls */}
      <div className="fixed right-3 bottom-12 lg:bottom-2.5 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label="Toggle fullscreen"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-white/92 hover:bg-white backdrop-blur-md border border-slate-200 shadow-md text-xs font-semibold text-slate-700 hover:text-[#007E3A] transition-colors cursor-pointer"
        >
          {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
        </button>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label="Open Settings (Shortcut: E)"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 hover:bg-[#D21034] text-white backdrop-blur-md border border-white/20 shadow-md text-xs font-semibold transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Settings</span>
          <kbd className="px-1.5 rounded bg-white/20 text-[10px] font-mono">E</kbd>
        </button>
      </div>

      {/* Admin & Live Sync Modal */}
      <AdminModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        user={user}
        isAuthorizedAdmin={isAuthorizedAdmin}
        isRootAdmin={isRootAdmin}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        boardMeta={boardMeta}
        announcements={announcements}
        events={events}
        soldiers={soldiers}
        photos={photos}
        admins={admins}
        syncStatus={syncStatus}
        lastSyncedLabel={lastSyncedLabel}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed top-5 right-5 z-[60] max-w-sm px-4 py-2.5 rounded-xl text-white text-xs font-semibold shadow-xl border ${
            toast.isError
              ? 'bg-[#8E0720] border-amber-300/60'
              : 'bg-slate-900 border-[#007E3A]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NoticeBoardApp />
    </ErrorBoundary>
  );
}
