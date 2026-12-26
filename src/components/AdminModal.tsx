import React, { useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Award,
  Calendar,
  FileSpreadsheet,
  Images,
  LogIn,
  LogOut,
  Megaphone,
  Pencil,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminRecord,
  AdminTabKey,
  BoardMeta,
  CloudSyncStatus,
  DATE_PATTERN,
  EventStatus,
  FIELD_LIMITS,
  MilitaryRank,
  MONTH_PATTERN,
  NoticeAnnouncement,
  OFFICIAL_RANKS,
  OperationType,
  ROOT_ADMIN_EMAIL,
  SoldierAward,
  SoldierCategory,
  UpcomingEvent,
  WeeklyPhoto,
} from '../types';
import { db, firebaseConfig, handleFirestoreError } from '../lib/firebase';
import {
  compressImageToDataUrl,
  createSafeId,
  estimateUtf8Bytes,
  fetchGoogleSheetsCsv,
  formatAwardMonth,
  formatEventDate,
  formatKilobytes,
  formatTimeDisplay,
  getEventStatus,
  getMaldivesCurrentMonthISO,
  processLogoTransparentPng,
} from '../lib/utils';
import { MnsDefaultCrestSvg } from './MaldivesFlagSvg';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isAuthorizedAdmin: boolean;
  isRootAdmin: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  boardMeta: BoardMeta;
  announcements: NoticeAnnouncement[];
  events: UpcomingEvent[];
  soldiers: SoldierAward[];
  photos: WeeklyPhoto[];
  admins: AdminRecord[];
  syncStatus: CloudSyncStatus;
  lastSyncedLabel: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

const TABS: { id: AdminTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'events', label: 'Upcoming Events', icon: Calendar },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'soldiers', label: 'Soldier of the Month', icon: Award },
  { id: 'photos', label: 'Weekly Photos', icon: Images },
  { id: 'sync', label: 'Instant Sync & Branding', icon: RefreshCw },
];

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  user,
  isAuthorizedAdmin,
  isRootAdmin,
  onSignIn,
  onSignOut,
  boardMeta,
  announcements,
  events,
  soldiers,
  photos,
  admins,
  syncStatus,
  lastSyncedLabel,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabKey>('events');
  const [busy, setBusy] = useState(false);

  // Upcoming Events Form
  const [evEditId, setEvEditId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evTime, setEvTime] = useState('');
  const [evDetails, setEvDetails] = useState('');

  // Announcements Form
  const [annEditId, setAnnEditId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTone, setAnnTone] = useState<'green' | 'red'>('green');

  // Soldiers Form
  const [solEditId, setSolEditId] = useState<string | null>(null);
  const [solCategory, setSolCategory] = useState<SoldierCategory>(SoldierCategory.NCO);
  const [solRank, setSolRank] = useState<MilitaryRank>('Sergeant');
  const [solFullName, setSolFullName] = useState('');
  const [solAwardTitle, setSolAwardTitle] = useState<string>(SoldierCategory.NCO);
  const [solAwardMonth, setSolAwardMonth] = useState<string>(getMaldivesCurrentMonthISO());
  const [solPhotoDataUrl, setSolPhotoDataUrl] = useState('');

  // Weekly Photos Form
  const [photoWeekLabel, setPhotoWeekLabel] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [carouselSecInput, setCarouselSecInput] = useState(String(boardMeta.carouselIntervalSec || 7));
  const replacePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetPhoto, setReplaceTargetPhoto] = useState<WeeklyPhoto | null>(null);

  // Branding & Sync Form
  const [removeBlackBg, setRemoveBlackBg] = useState(true);
  const [sheetsUrlInput, setSheetsUrlInput] = useState(boardMeta.sheetsCsvUrl || '');
  const [refreshMinInput, setRefreshMinInput] = useState(String(boardMeta.autoRefreshMinutes || 5));
  const [marqueeNoteInput, setMarqueeNoteInput] = useState(boardMeta.marqueeNote || '');

  // Extra Admin UID Form (Root Admin only)
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  // Sync local input drafts when opening modal
  React.useEffect(() => {
    if (isOpen) {
      setCarouselSecInput(String(boardMeta.carouselIntervalSec || 7));
      setSheetsUrlInput(boardMeta.sheetsCsvUrl || '');
      setRefreshMinInput(String(boardMeta.autoRefreshMinutes || 5));
      setMarqueeNoteInput(boardMeta.marqueeNote || '');
    }
  }, [isOpen, boardMeta]);

  const sizeMetrics = useMemo(() => {
    const largestDocBytes = Math.max(
      estimateUtf8Bytes(boardMeta),
      ...announcements.map((a) => estimateUtf8Bytes(a)),
      ...events.map((e) => estimateUtf8Bytes(e)),
      ...soldiers.map((s) => estimateUtf8Bytes(s)),
      ...photos.map((p) => estimateUtf8Bytes(p)),
      0,
    );
    const totalBytes = estimateUtf8Bytes({ boardMeta, announcements, events, soldiers, photos });
    const pct = Math.min(100, Math.round((largestDocBytes / FIELD_LIMITS.FIRESTORE_SAFE_DOC_BYTES) * 100));
    return { largestDocBytes, totalBytes, pct };
  }, [boardMeta, announcements, events, soldiers, photos]);

  const sortedEvents = useMemo(
    () =>
      [...events].sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return (a.time || '23:59').localeCompare(b.time || '23:59');
      }),
    [events],
  );

  if (!isOpen) return null;

  const ensureAdminReady = (): boolean => {
    if (!user || !isAuthorizedAdmin) {
      onNotify('Sign in with an authorized administrator Google account to save changes.', true);
      return false;
    }
    return true;
  };

  // Safe error toast helper that still logs structured JSON via handleFirestoreError
  const reportWriteError = (error: unknown, op: OperationType, path: string) => {
    try {
      handleFirestoreError(error, op, path);
    } catch (wrapped) {
      const msg = wrapped instanceof Error ? wrapped.message : String(wrapped);
      let display = 'Firestore operation failed.';
      try {
        const parsed = JSON.parse(msg);
        if (parsed.error) display = parsed.error;
      } catch {
        display = msg;
      }
      onNotify(display, true);
    }
  };

  const upsertBoardMeta = async (patch: Partial<BoardMeta>) => {
    if (!ensureAdminReady() || !user) return false;
    const payload = {
      customLogoDataUrl: patch.customLogoDataUrl ?? boardMeta.customLogoDataUrl ?? '',
      carouselIntervalSec: Math.min(
        FIELD_LIMITS.CAROUSEL_MAX_SEC,
        Math.max(FIELD_LIMITS.CAROUSEL_MIN_SEC, Number(patch.carouselIntervalSec ?? boardMeta.carouselIntervalSec) || 7),
      ),
      autoRefreshMinutes: Math.min(
        FIELD_LIMITS.REFRESH_MAX,
        Math.max(FIELD_LIMITS.REFRESH_MIN, Number(patch.autoRefreshMinutes ?? boardMeta.autoRefreshMinutes) || 5),
      ),
      sheetsCsvUrl: (patch.sheetsCsvUrl ?? boardMeta.sheetsCsvUrl ?? '').slice(0, FIELD_LIMITS.SHEETS_URL_MAX),
      marqueeNote: (patch.marqueeNote ?? boardMeta.marqueeNote ?? '').slice(0, FIELD_LIMITS.MARQUEE_NOTE_MAX),
      updatedAt: serverTimestamp(),
      updatedByUid: user.uid,
    };

    if (estimateUtf8Bytes(payload) > FIELD_LIMITS.FIRESTORE_SAFE_DOC_BYTES) {
      onNotify('1 MB guard blocked write: Board settings exceed safe document limit.', true);
      return false;
    }

    try {
      await setDoc(doc(db, 'board_meta', 'main'), payload);
      return true;
    } catch (error) {
      reportWriteError(error, OperationType.WRITE, 'board_meta/main');
      return false;
    }
  };

  // ---------------- EVENTS CRUD ----------------
  const resetEventForm = () => {
    setEvEditId(null);
    setEvTitle('');
    setEvDate('');
    setEvTime('');
    setEvDetails('');
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdminReady() || !user) return;
    const title = evTitle.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
    const date = evDate.trim();
    if (!title || !DATE_PATTERN.test(date)) {
      onNotify('Please provide a valid event title and YYYY-MM-DD date.', true);
      return;
    }
    setBusy(true);
    try {
      if (evEditId) {
        await updateDoc(doc(db, 'events', evEditId), {
          title,
          date,
          time: evTime.trim().slice(0, 10),
          details: evDetails.trim().slice(0, FIELD_LIMITS.DETAILS_MAX),
          updatedAt: serverTimestamp(),
        });
        onNotify('Event updated and pushed live.');
      } else {
        await setDoc(doc(db, 'events', createSafeId()), {
          title,
          date,
          time: evTime.trim().slice(0, 10),
          details: evDetails.trim().slice(0, FIELD_LIMITS.DETAILS_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ownerId: user.uid,
        });
        onNotify('Event added and synced to TV displays.');
      }
      resetEventForm();
    } catch (error) {
      reportWriteError(error, evEditId ? OperationType.UPDATE : OperationType.CREATE, 'events');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!ensureAdminReady()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'events', id));
      onNotify('Event removed.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, `events/${id}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- ANNOUNCEMENTS CRUD ----------------
  const resetAnnForm = () => {
    setAnnEditId(null);
    setAnnTitle('');
    setAnnBody('');
    setAnnTone('green');
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdminReady() || !user) return;
    const title = annTitle.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
    if (!title) {
      onNotify('Please enter an announcement title.', true);
      return;
    }
    setBusy(true);
    try {
      if (annEditId) {
        await updateDoc(doc(db, 'announcements', annEditId), {
          title,
          body: annBody.trim().slice(0, FIELD_LIMITS.BODY_MAX),
          tone: annTone,
          updatedAt: serverTimestamp(),
        });
        onNotify('Announcement updated.');
      } else {
        await addDoc(collection(db, 'announcements'), {
          title,
          body: annBody.trim().slice(0, FIELD_LIMITS.BODY_MAX),
          tone: annTone,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ownerId: user.uid,
        });
        onNotify('Announcement published live.');
      }
      resetAnnForm();
    } catch (error) {
      reportWriteError(error, annEditId ? OperationType.UPDATE : OperationType.CREATE, 'announcements');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!ensureAdminReady()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'announcements', id));
      onNotify('Announcement deleted.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, `announcements/${id}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- SOLDIERS CRUD ----------------
  const resetSoldierForm = () => {
    setSolEditId(null);
    setSolCategory(SoldierCategory.NCO);
    setSolRank('Sergeant');
    setSolFullName('');
    setSolAwardTitle(SoldierCategory.NCO);
    setSolAwardMonth(getMaldivesCurrentMonthISO());
    setSolPhotoDataUrl('');
  };

  const handleSoldierPhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const compressed = await compressImageToDataUrl(
        file,
        380,
        460,
        FIELD_LIMITS.SOLDIER_PHOTO_MAX,
      );
      setSolPhotoDataUrl(compressed);
      onNotify(`Portrait optimized (${formatKilobytes(compressed.length)}).`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Failed to process portrait.', true);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSaveSoldier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ensureAdminReady() || !user) return;
    const fullName = solFullName.trim().slice(0, FIELD_LIMITS.FULL_NAME_MAX);
    const awardTitle = solAwardTitle.trim().slice(0, FIELD_LIMITS.AWARD_TITLE_MAX);
    if (!fullName || !awardTitle || !MONTH_PATTERN.test(solAwardMonth)) {
      onNotify('Please complete soldier name, award title, and YYYY-MM month.', true);
      return;
    }
    setBusy(true);
    try {
      if (solEditId) {
        await updateDoc(doc(db, 'soldiers', solEditId), {
          category: solCategory,
          rank: solRank,
          fullName,
          awardTitle,
          awardMonth: solAwardMonth,
          photoDataUrl: solPhotoDataUrl,
          updatedAt: serverTimestamp(),
        });
        onNotify('Soldier profile updated.');
      } else {
        await setDoc(doc(db, 'soldiers', createSafeId()), {
          category: solCategory,
          rank: solRank,
          fullName,
          awardTitle,
          awardMonth: solAwardMonth,
          photoDataUrl: solPhotoDataUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ownerId: user.uid,
        });
        onNotify('Soldier profile published to Honor Roll.');
      }
      resetSoldierForm();
    } catch (error) {
      reportWriteError(error, solEditId ? OperationType.UPDATE : OperationType.CREATE, 'soldiers');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSoldier = async (id: string) => {
    if (!ensureAdminReady()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'soldiers', id));
      onNotify('Soldier profile removed.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, `soldiers/${id}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- WEEKLY PHOTOS CRUD ----------------
  const handleUploadWeeklyPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !ensureAdminReady() || !user) return;
    setBusy(true);
    try {
      let sortBase = photos.reduce((max, p) => Math.max(max, p.sortOrder || 0), 0);
      for (const file of files) {
        const dataUrl = await compressImageToDataUrl(
          file,
          960,
          640,
          FIELD_LIMITS.WEEKLY_PHOTO_MAX,
        );
        sortBase += 1;
        await setDoc(doc(db, 'weekly_photos', createSafeId()), {
          dataUrl,
          weekLabel: photoWeekLabel.trim().slice(0, FIELD_LIMITS.WEEK_LABEL_MAX),
          caption: photoCaption.trim().slice(0, FIELD_LIMITS.CAPTION_MAX),
          sortOrder: sortBase,
          createdAt: serverTimestamp(),
          ownerId: user.uid,
        });
      }
      setPhotoWeekLabel('');
      setPhotoCaption('');
      onNotify(`Uploaded ${files.length} optimized photo(s) to Weekly Highlights.`);
    } catch (error) {
      reportWriteError(error, OperationType.CREATE, 'weekly_photos');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleReplacePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replaceTargetPhoto || !ensureAdminReady()) return;
    setBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(
        file,
        960,
        640,
        FIELD_LIMITS.WEEKLY_PHOTO_MAX,
      );
      await updateDoc(doc(db, 'weekly_photos', replaceTargetPhoto.id), { dataUrl });
      onNotify('Weekly photograph replaced live.');
    } catch (error) {
      reportWriteError(error, OperationType.UPDATE, `weekly_photos/${replaceTargetPhoto.id}`);
    } finally {
      setReplaceTargetPhoto(null);
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleDeletePhoto = async (id: string) => {
    if (!ensureAdminReady()) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'weekly_photos', id));
      onNotify('Photograph removed from slideshow.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, `weekly_photos/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCarouselSpeed = async () => {
    const sec = Math.min(
      FIELD_LIMITS.CAROUSEL_MAX_SEC,
      Math.max(FIELD_LIMITS.CAROUSEL_MIN_SEC, Number(carouselSecInput) || 7),
    );
    setBusy(true);
    const ok = await upsertBoardMeta({ carouselIntervalSec: sec });
    setBusy(false);
    if (ok) onNotify(`Slideshow interval updated to ${sec}s.`);
  };

  // ---------------- BRANDING & SYNC ----------------
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !ensureAdminReady()) return;
    setBusy(true);
    try {
      const pngUrl = await processLogoTransparentPng(file, removeBlackBg);
      const ok = await upsertBoardMeta({ customLogoDataUrl: pngUrl });
      if (ok) onNotify('Custom logo saved permanently with PNG transparency.');
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Logo upload failed.', true);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleResetLogo = async () => {
    setBusy(true);
    const ok = await upsertBoardMeta({ customLogoDataUrl: '' });
    setBusy(false);
    if (ok) onNotify('Restored default MNS vector crest.');
  };

  const handleSaveSyncSettings = async () => {
    const mins = Math.min(
      FIELD_LIMITS.REFRESH_MAX,
      Math.max(FIELD_LIMITS.REFRESH_MIN, Number(refreshMinInput) || 5),
    );
    setBusy(true);
    const ok = await upsertBoardMeta({
      sheetsCsvUrl: sheetsUrlInput.trim(),
      autoRefreshMinutes: mins,
      marqueeNote: marqueeNoteInput.trim(),
    });
    setBusy(false);
    if (ok) onNotify('Sync and ticker settings saved.');
  };

  const handleSyncSheetsNow = async () => {
    if (!ensureAdminReady() || !user) return;
    setBusy(true);
    try {
      const parsed = await fetchGoogleSheetsCsv(sheetsUrlInput);
      await upsertBoardMeta({
        sheetsCsvUrl: sheetsUrlInput.trim(),
        autoRefreshMinutes: Number(refreshMinInput) || 5,
      });

      for (const ev of parsed.events) {
        await setDoc(doc(db, 'events', createSafeId()), {
          title: ev.title,
          date: ev.date,
          time: ev.time,
          details: ev.details,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ownerId: user.uid,
        });
      }

      for (const ann of parsed.announcements) {
        await setDoc(doc(db, 'announcements', createSafeId()), {
          title: ann.title,
          body: ann.body,
          tone: ann.tone,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ownerId: user.uid,
        });
      }

      onNotify(
        `Synced ${parsed.events.length} event(s) and ${parsed.announcements.length} notice(s) from Google Sheets CSV.`,
      );
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Google Sheets CSV sync failed.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRootAdmin || !user) return;
    const uidTrim = newAdminUid.trim();
    const emailTrim = newAdminEmail.trim();
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(uidTrim) || !emailTrim.includes('@')) {
      onNotify('Enter a valid Firebase Auth UID and email address.', true);
      return;
    }
    setBusy(true);
    try {
      await setDoc(doc(db, 'admins', uidTrim), {
        email: emailTrim.slice(0, 200),
        addedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      onNotify(`Added authorized admin: ${emailTrim}`);
    } catch (error) {
      reportWriteError(error, OperationType.CREATE, `admins/${uidTrim}`);
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdmin = async (adminId: string) => {
    if (!isRootAdmin) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'admins', adminId));
      onNotify('Administrator access revoked.');
    } catch (error) {
      reportWriteError(error, OperationType.DELETE, `admins/${adminId}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="MNS Notice Board Administration"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-gradient-to-r from-[#8E0720] via-[#D21034] to-[#8E0720] text-white border-b-4 border-[#007E3A]">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#FFF3B0] shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display font-bold text-base sm:text-lg tracking-wide uppercase">
                MNS Notice Board Settings
              </h2>
              <p className="text-[11px] text-white/85">
                Real-time Firestore sync across all connected TV displays
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex flex-col items-end text-[11px]">
              <span className="text-white/80">1 MB Document Size Guard</span>
              <span
                className={`font-mono font-bold tabular-nums ${
                  sizeMetrics.pct > 85
                    ? 'text-rose-200'
                    : sizeMetrics.pct > 60
                      ? 'text-amber-200'
                      : 'text-emerald-200'
                }`}
              >
                Max doc: {formatKilobytes(sizeMetrics.largestDocBytes)} / 950 KB
              </span>
            </div>

            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#8E0720] hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Admin Sign In
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings modal"
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Status Banner */}
        {!user && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-amber-50 border-b border-amber-200 text-amber-950 text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                You are in <strong>read-only TV viewer mode</strong>. Sign in with an authorized administrator Google account to add or edit content.
              </span>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-3 py-1.5 rounded-lg bg-[#007E3A] hover:bg-[#005929] text-white font-semibold cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {user && !isAuthorizedAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 bg-rose-50 border-b border-rose-200 text-rose-950 text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D21034] shrink-0" />
              <span>
                Signed in as <strong>{user.email}</strong> (UID: <code className="font-mono">{user.uid}</code>), which does not have administrator write permissions yet.
              </span>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex overflow-x-auto slim-scroll gap-1 px-4 pt-2.5 bg-slate-50 border-b border-slate-200 shrink-0">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#D21034] border-[#D21034]'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto slim-scroll p-5 space-y-5">
          {/* TAB 1: UPCOMING EVENTS */}
          {activeTab === 'events' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveEvent}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.TITLE_MAX}
                    value={evTitle}
                    onChange={(e) => setEvTitle(e.target.value)}
                    placeholder="e.g., Commandant Inspection Parade"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Date (Maldives) *
                  </label>
                  <input
                    type="date"
                    required
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Time (Optional)
                  </label>
                  <input
                    type="time"
                    value={evTime}
                    onChange={(e) => setEvTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-2 flex items-end gap-1.5">
                  <button
                    type="submit"
                    disabled={busy || !isAuthorizedAdmin}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#D21034] hover:bg-[#8E0720] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {evEditId ? 'Update' : 'Add'}
                  </button>
                  {evEditId && (
                    <button
                      type="button"
                      onClick={resetEventForm}
                      className="px-2.5 py-2 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Additional Information (Location, Dress Code, Notes)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.DETAILS_MAX}
                    value={evDetails}
                    onChange={(e) => setEvDetails(e.target.value)}
                    placeholder="e.g., Main Parade Square · No. 4 Camouflage"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </form>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Scheduled Events ({sortedEvents.length})
                </h3>
                {sortedEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No upcoming events scheduled.</p>
                ) : (
                  sortedEvents.map((ev) => {
                    const status = getEventStatus(ev.date);
                    const statusClass =
                      status === EventStatus.TODAY
                        ? 'bg-rose-100 text-[#D21034]'
                        : status === EventStatus.TOMORROW
                          ? 'bg-emerald-100 text-[#007E3A]'
                          : status === EventStatus.EXPIRED
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-sky-100 text-sky-800';
                    return (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {ev.title}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusClass}`}>
                              {status}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {formatEventDate(ev.date)}
                            {ev.time ? ` · ${formatTimeDisplay(ev.time)}` : ''}
                            {ev.details ? ` · ${ev.details}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={!isAuthorizedAdmin}
                            onClick={() => {
                              setEvEditId(ev.id);
                              setEvTitle(ev.title);
                              setEvDate(ev.date);
                              setEvTime(ev.time || '');
                              setEvDetails(ev.details || '');
                            }}
                            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                            aria-label="Edit event"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || !isAuthorizedAdmin}
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[#D21034] cursor-pointer"
                            aria-label="Delete event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ANNOUNCEMENTS */}
          {activeTab === 'announcements' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveAnnouncement}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="md:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Announcement Title *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.TITLE_MAX}
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="e.g., Dining Hall Schedule Update"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Highlight Style
                  </label>
                  <select
                    value={annTone}
                    onChange={(e) => setAnnTone(e.target.value === 'red' ? 'red' : 'green')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="green">Standard (Green)</option>
                    <option value="red">Priority (Red)</option>
                  </select>
                </div>
                <div className="md:col-span-3 flex items-end gap-1.5">
                  <button
                    type="submit"
                    disabled={busy || !isAuthorizedAdmin}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#007E3A] hover:bg-[#005929] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    {annEditId ? 'Update' : 'Publish'}
                  </button>
                  {annEditId && (
                    <button
                      type="button"
                      onClick={resetAnnForm}
                      className="px-2.5 py-2 rounded-lg bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div className="md:col-span-12">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Details (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.BODY_MAX}
                    value={annBody}
                    onChange={(e) => setAnnBody(e.target.value)}
                    placeholder="Enter notice message..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              </form>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Active Announcements ({announcements.length})
                </h3>
                {announcements.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    General announcements list is empty by default. Add entries above to publish live.
                  </p>
                ) : (
                  announcements.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.tone === 'red'
                                ? 'bg-rose-100 text-[#D21034]'
                                : 'bg-emerald-100 text-[#007E3A]'
                            }`}
                          >
                            {item.tone === 'red' ? 'Priority' : 'Standard'}
                          </span>
                        </div>
                        {item.body && <p className="text-xs text-slate-500 mt-0.5">{item.body}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!isAuthorizedAdmin}
                          onClick={() => {
                            setAnnEditId(item.id);
                            setAnnTitle(item.title);
                            setAnnBody(item.body || '');
                            setAnnTone(item.tone);
                          }}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                          aria-label="Edit announcement"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || !isAuthorizedAdmin}
                          onClick={() => handleDeleteAnnouncement(item.id)}
                          className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[#D21034] cursor-pointer"
                          aria-label="Delete announcement"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SOLDIER OF THE MONTH */}
          {activeTab === 'soldiers' && (
            <div className="space-y-4">
              <form
                onSubmit={handleSaveSoldier}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Award Category *
                  </label>
                  <select
                    value={solCategory}
                    onChange={(e) => {
                      const val = e.target.value as SoldierCategory;
                      setSolCategory(val);
                      if (!solEditId) setSolAwardTitle(val);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={SoldierCategory.NCO}>NCO OF THE MONTH</option>
                    <option value={SoldierCategory.PRIVATE}>PRIVATE OF THE MONTH</option>
                    <option value={SoldierCategory.OUTSTANDING}>Additional Outstanding Soldier</option>
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Military Rank *
                  </label>
                  <select
                    value={solRank}
                    onChange={(e) => setSolRank(e.target.value as MilitaryRank)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {OFFICIAL_RANKS.map((rank) => (
                      <option key={rank} value={rank}>
                        {rank}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Award Month *
                  </label>
                  <input
                    type="month"
                    required
                    value={solAwardMonth}
                    onChange={(e) => setSolAwardMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>

                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.FULL_NAME_MAX}
                    value={solFullName}
                    onChange={(e) => setSolFullName(e.target.value)}
                    placeholder="e.g., Ibrahim Shaffaf"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Award Title Ribbon *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.AWARD_TITLE_MAX}
                    value={solAwardTitle}
                    onChange={(e) => setSolAwardTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Portrait Photo
                  </label>
                  <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {solPhotoDataUrl ? 'Change Photo' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleSoldierPhotoSelect}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-3">
                    {solPhotoDataUrl && (
                      <img
                        src={solPhotoDataUrl}
                        alt="Portrait preview"
                        className="w-11 h-13 rounded-lg object-cover border-2 border-[#D4AF37]"
                      />
                    )}
                    <span className="text-xs text-slate-500">
                      Adding more than 2 soldiers automatically enables TV page rotation.
                    </span>
                  </div>
                  <div className="flex gap-2">
                    {solEditId && (
                      <button
                        type="button"
                        onClick={resetSoldierForm}
                        className="px-3.5 py-2 rounded-lg bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={busy || !isAuthorizedAdmin}
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-[#D21034] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                    >
                      {solEditId ? 'Update Soldier' : 'Save Soldier Profile'}
                    </button>
                  </div>
                </div>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {soldiers.length === 0 ? (
                  <p className="text-xs text-slate-400">No soldier profiles added yet.</p>
                ) : (
                  soldiers.map((soldier) => (
                    <div
                      key={soldier.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {soldier.photoDataUrl && (
                          <img
                            src={soldier.photoDataUrl}
                            alt={soldier.fullName}
                            className="w-11 h-13 rounded-lg object-cover border-2 border-[#D4AF37] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">
                            {soldier.rank} {soldier.fullName}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {soldier.awardTitle} · {formatAwardMonth(soldier.awardMonth)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={!isAuthorizedAdmin}
                          onClick={() => {
                            setSolEditId(soldier.id);
                            setSolCategory(soldier.category);
                            setSolRank(soldier.rank);
                            setSolFullName(soldier.fullName);
                            setSolAwardTitle(soldier.awardTitle);
                            setSolAwardMonth(soldier.awardMonth);
                            setSolPhotoDataUrl(soldier.photoDataUrl || '');
                          }}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 cursor-pointer"
                          aria-label="Edit soldier"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy || !isAuthorizedAdmin}
                          onClick={() => handleDeleteSoldier(soldier.id)}
                          className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-[#D21034] cursor-pointer"
                          aria-label="Delete soldier"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: WEEKLY PHOTOS */}
          {activeTab === 'photos' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Week Label (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.WEEK_LABEL_MAX}
                    value={photoWeekLabel}
                    onChange={(e) => setPhotoWeekLabel(e.target.value)}
                    placeholder="e.g., Week 52 · Dec 2026"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Caption (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.CAPTION_MAX}
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="e.g., Morning Drill & Training Exercises"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
                <div className="md:col-span-3 flex items-end">
                  <label
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#007E3A] hover:bg-[#005929] text-white text-sm font-semibold cursor-pointer ${
                      busy || !isAuthorizedAdmin ? 'opacity-50 pointer-events-none' : ''
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    {busy ? 'Compressing...' : 'Upload Photos'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={busy || !isAuthorizedAdmin}
                      onChange={handleUploadWeeklyPhotos}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-100 border border-slate-200 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="font-semibold text-slate-700">Carousel Interval (sec):</span>
                  <input
                    type="number"
                    min={FIELD_LIMITS.CAROUSEL_MIN_SEC}
                    max={FIELD_LIMITS.CAROUSEL_MAX_SEC}
                    value={carouselSecInput}
                    onChange={(e) => setCarouselSecInput(e.target.value)}
                    className="w-18 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy || !isAuthorizedAdmin}
                    onClick={handleSaveCarouselSpeed}
                    className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-950 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                <span className="text-slate-500">
                  Photos are compressed client-side and stored as separate Firestore documents.
                </span>
              </div>

              <input
                ref={replacePhotoInputRef}
                type="file"
                accept="image/*"
                onChange={handleReplacePhotoFile}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {photos.length === 0 ? (
                  <p className="text-xs text-slate-400">No weekly photographs uploaded yet.</p>
                ) : (
                  photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="rounded-xl border border-slate-200 overflow-hidden bg-white flex flex-col"
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || 'Weekly Highlight'}
                        className="w-full h-36 object-cover bg-slate-900"
                      />
                      <div className="p-2.5 flex flex-col gap-2">
                        <div className="min-w-0">
                          {photo.weekLabel && (
                            <div className="text-[10px] font-bold text-[#007E3A] uppercase truncate">
                              {photo.weekLabel}
                            </div>
                          )}
                          <div className="text-xs font-medium text-slate-700 truncate">
                            {photo.caption || 'Weekly Highlight'}
                          </div>
                        </div>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busy || !isAuthorizedAdmin}
                            onClick={() => {
                              setReplaceTargetPhoto(photo);
                              replacePhotoInputRef.current?.click();
                            }}
                            className="flex-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Replace
                          </button>
                          <button
                            type="button"
                            disabled={busy || !isAuthorizedAdmin}
                            onClick={() => handleDeletePhoto(photo.id)}
                            className="flex-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-xs font-semibold text-[#D21034] cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: INSTANT SYNC & BRANDING */}
          {activeTab === 'sync' && (
            <div className="space-y-4">
              {/* Custom Logo with Auto Black-Background Removal */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Official Crest / Custom Logo
                    </h3>
                    <p className="text-xs text-slate-500">
                      Supports automatic client-side black-background removal and transparent PNG persistence.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !isAuthorizedAdmin || !boardMeta.customLogoDataUrl}
                    onClick={handleResetLogo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-45 text-[#D21034] text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Default
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="w-16 h-16 rounded-xl bg-white border border-slate-300 p-1.5 flex items-center justify-center shadow-sm">
                    {boardMeta.customLogoDataUrl ? (
                      <img
                        src={boardMeta.customLogoDataUrl}
                        alt="Current crest"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <MnsDefaultCrestSvg />
                    )}
                  </div>

                  <div className="flex-1 min-w-[220px] space-y-2">
                    <label
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer ${
                        busy || !isAuthorizedAdmin ? 'opacity-50 pointer-events-none' : ''
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Custom Logo
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy || !isAuthorizedAdmin}
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 font-medium">
                      <input
                        type="checkbox"
                        checked={removeBlackBg}
                        onChange={(e) => setRemoveBlackBg(e.target.checked)}
                        className="rounded"
                      />
                      Automatically remove black/near-black background and export transparent PNG
                    </label>
                  </div>
                </div>
              </div>

              {/* Google Sheets CSV Live Sync */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#007E3A]" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Google Sheets CSV Live Sync (Cache-Busted)
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  Publish your Google Sheet as CSV with columns <code className="bg-slate-200 px-1 rounded">type,title,date,time,details,tone</code>.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-7">
                    <input
                      type="url"
                      maxLength={FIELD_LIMITS.SHEETS_URL_MAX}
                      value={sheetsUrlInput}
                      onChange={(e) => setSheetsUrlInput(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <input
                      type="number"
                      min={FIELD_LIMITS.REFRESH_MIN}
                      max={FIELD_LIMITS.REFRESH_MAX}
                      value={refreshMinInput}
                      onChange={(e) => setRefreshMinInput(e.target.value)}
                      title="Auto-refresh interval (minutes)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                    />
                  </div>
                  <div className="md:col-span-3 flex gap-1.5">
                    <button
                      type="button"
                      disabled={busy || !isAuthorizedAdmin}
                      onClick={handleSyncSheetsNow}
                      className="flex-1 px-3 py-2 rounded-lg bg-[#007E3A] hover:bg-[#005929] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      Sync CSV Now
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Default Marquee Ticker Message (Shown when no notices/events are active)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.MARQUEE_NOTE_MAX}
                      value={marqueeNoteInput}
                      onChange={(e) => setMarqueeNoteInput(e.target.value)}
                      placeholder="Maldives National Service Training School, Lhaviyani Atoll"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                    <button
                      type="button"
                      disabled={busy || !isAuthorizedAdmin}
                      onClick={handleSaveSyncSettings}
                      className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Settings
                    </button>
                  </div>
                </div>
              </div>

              {/* Firestore Real-Time Diagnostics & 1 MB Guard */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    Cloud Sync &amp; 1 MB Document Size Guard
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    State: {syncStatus.toUpperCase()} · Last Sync: {lastSyncedLabel}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      sizeMetrics.pct > 85
                        ? 'bg-[#D21034]'
                        : sizeMetrics.pct > 60
                          ? 'bg-amber-500'
                          : 'bg-[#007E3A]'
                    }`}
                    style={{ width: `${sizeMetrics.pct}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-600 font-mono">
                  <span>
                    Project: {firebaseConfig.projectId} · DB: {firebaseConfig.firestoreDatabaseId}
                  </span>
                  <span>
                    Largest doc: {formatKilobytes(sizeMetrics.largestDocBytes)} / 950 KB · Total:{' '}
                    {formatKilobytes(sizeMetrics.totalBytes)}
                  </span>
                </div>
              </div>

              {/* Authorized Admins Registry (Root Admin Only) */}
              {isRootAdmin && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">Authorized Administrators</h3>
                    <p className="text-xs text-slate-500">
                      Root admin (<span className="font-mono">{ROOT_ADMIN_EMAIL}</span>) can grant or revoke write access by Firebase Auth UID.
                    </p>
                  </div>
                  <form onSubmit={handleAddAdmin} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      required
                      value={newAdminUid}
                      onChange={(e) => setNewAdminUid(e.target.value)}
                      placeholder="Firebase Auth UID"
                      className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                    <input
                      type="email"
                      required
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder="staff@example.com"
                      className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#007E3A] hover:bg-[#005929] text-white text-xs font-semibold cursor-pointer"
                    >
                      Grant
                    </button>
                  </form>

                  {admins.length > 0 && (
                    <div className="space-y-1.5">
                      {admins.map((adm) => (
                        <div
                          key={adm.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          <div className="min-w-0 truncate">
                            <strong>{adm.email}</strong>{' '}
                            <span className="text-slate-400 font-mono">({adm.id})</span>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRemoveAdmin(adm.id)}
                            className="text-[#D21034] font-semibold hover:underline cursor-pointer shrink-0"
                          >
                            Revoke
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
