export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export enum EventStatus {
  TODAY = 'TODAY',
  TOMORROW = 'TOMORROW',
  UPCOMING = 'UPCOMING',
  EXPIRED = 'EXPIRED',
}

export enum SoldierCategory {
  NCO = 'NCO OF THE MONTH',
  PRIVATE = 'PRIVATE OF THE MONTH',
  OUTSTANDING = 'OUTSTANDING SOLDIER',
}

export const OFFICIAL_RANKS = [
  'Private',
  'Lance Corporal',
  'Corporal',
  'Sergeant',
  'Staff Sergeant',
  'Sergeant First Class',
  'First Sergeant',
] as const;

export type MilitaryRank = (typeof OFFICIAL_RANKS)[number];

// Verbatim limits synchronized with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  LOGO_DATA_URL_MAX: 200000,
  SOLDIER_PHOTO_MAX: 250000,
  WEEKLY_PHOTO_MAX: 350000,
  FIRESTORE_SAFE_DOC_BYTES: 950 * 1024,
  SHEETS_URL_MAX: 1000,
  MARQUEE_NOTE_MAX: 400,
  TITLE_MAX: 160,
  BODY_MAX: 800,
  DETAILS_MAX: 400,
  FULL_NAME_MAX: 120,
  AWARD_TITLE_MAX: 80,
  WEEK_LABEL_MAX: 80,
  CAPTION_MAX: 200,
  CAROUSEL_MIN_SEC: 3,
  CAROUSEL_MAX_SEC: 60,
  REFRESH_MIN: 1,
  REFRESH_MAX: 60,
} as const;

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_PATTERN = /^\d{4}-\d{2}$/;
export const DOC_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export const ROOT_ADMIN_EMAIL = 'taqwatraveller@gmail.com';
export const MALDIVES_TIMEZONE = 'Indian/Maldives';

export interface FirestoreTimestampLike {
  toDate?: () => Date;
  seconds?: number;
}

export interface BoardMeta {
  customLogoDataUrl?: string;
  carouselIntervalSec: number;
  autoRefreshMinutes: number;
  sheetsCsvUrl?: string;
  marqueeNote?: string;
  updatedAt?: FirestoreTimestampLike | null;
  updatedByUid?: string;
}

export interface NoticeAnnouncement {
  id: string;
  title: string;
  body?: string;
  tone: 'green' | 'red';
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
  ownerId: string;
}

export interface UpcomingEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  details?: string;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
  ownerId: string;
}

export interface SoldierAward {
  id: string;
  category: SoldierCategory;
  rank: MilitaryRank;
  fullName: string;
  awardTitle: string;
  awardMonth: string; // YYYY-MM
  photoDataUrl?: string;
  createdAt?: FirestoreTimestampLike | null;
  updatedAt?: FirestoreTimestampLike | null;
  ownerId: string;
}

export interface WeeklyPhoto {
  id: string;
  dataUrl: string;
  weekLabel?: string;
  caption?: string;
  sortOrder: number;
  createdAt?: FirestoreTimestampLike | null;
  ownerId: string;
}

export interface AdminRecord {
  id: string; // Firebase Auth UID
  email: string;
  addedByUid: string;
  createdAt?: FirestoreTimestampLike | null;
}

export type CloudSyncStatus = 'connecting' | 'live' | 'reconnecting' | 'offline' | 'error';

export type AdminTabKey = 'events' | 'announcements' | 'soldiers' | 'photos' | 'sync';
