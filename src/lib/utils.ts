import { EventStatus, FIELD_LIMITS, MALDIVES_TIMEZONE } from '../types';

export function createSafeId(): string {
  const raw =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function getMaldivesTodayISO(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: MALDIVES_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getMaldivesCurrentMonthISO(): string {
  return getMaldivesTodayISO().slice(0, 7);
}

export function getEventStatus(dateStr: string): EventStatus {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return EventStatus.EXPIRED;
  }
  const todayISO = getMaldivesTodayISO();
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const [ey, em, ed] = dateStr.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(ty, tm - 1, td)) / 86400000,
  );
  if (diffDays < 0) return EventStatus.EXPIRED;
  if (diffDays === 0) return EventStatus.TODAY;
  if (diffDays === 1) return EventStatus.TOMORROW;
  return EventStatus.UPCOMING;
}

export function formatEventDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatTimeDisplay(timeStr?: string): string {
  if (!timeStr) return '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return timeStr;
  let hour = parseInt(match[1], 10);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  hour = hour % 12 || 12;
  return `${String(hour).padStart(2, '0')}:${match[2]} ${suffix}`;
}

export function formatAwardMonth(monthStr: string): string {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, 1)));
}

export function formatLiveClock(date: Date = new Date()): { time: string; date: string } {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: MALDIVES_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const formattedDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: MALDIVES_TIMEZONE,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(date);

  return { time, date: formattedDate };
}

export function formatSyncClock(date: Date | null): string {
  if (!date) return 'Waiting';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: MALDIVES_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function estimateUtf8Bytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

export function formatKilobytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Compresses an uploaded image adaptively so base64 dataUrl stays safely inside
 * the Firestore document size budget defined in firebase-blueprint.json.
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  maxChars: number,
): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    let quality = 0.78;
    let scale = Math.min(maxWidth / bitmap.width, maxHeight / bitmap.height, 1);

    for (let attempt = 0; attempt < 6; attempt++) {
      const targetW = Math.max(1, Math.round(bitmap.width * scale));
      const targetH = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize canvas context.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);

      let dataUrl = canvas.toDataURL('image/webp', quality);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }

      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }

      quality = Math.max(0.42, quality - 0.1);
      scale *= 0.82;
    }
    throw new Error('Image is still too large after compression. Try a smaller photo.');
  } finally {
    bitmap.close();
  }
}

/**
 * Processes an uploaded crest/logo image client-side with optional automatic
 * black/near-black background removal and transparent PNG output.
 */
export async function processLogoTransparentPng(
  file: File,
  removeBlackBackground: boolean,
): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    let maxDim = 240;
    for (let attempt = 0; attempt < 4; attempt++) {
      const ratio = Math.min(maxDim / bitmap.width, maxDim / bitmap.height, 1);
      const w = Math.max(1, Math.round(bitmap.width * ratio));
      const h = Math.max(1, Math.round(bitmap.height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Could not initialize canvas context.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, w, h);

      if (removeBlackBackground) {
        const imgData = ctx.getImageData(0, 0, w, h);
        const pixels = imgData.data;
        const hardThreshold = 34;
        const softEdge = 74;

        for (let i = 0; i < pixels.length; i += 4) {
          const maxChannel = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
          if (maxChannel <= hardThreshold) {
            pixels[i + 3] = 0;
          } else if (maxChannel < softEdge) {
            const alphaScale = (maxChannel - hardThreshold) / (softEdge - hardThreshold);
            pixels[i + 3] = Math.round(pixels[i + 3] * alphaScale);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      }

      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= FIELD_LIMITS.LOGO_DATA_URL_MAX) {
        return pngUrl;
      }
      maxDim = Math.round(maxDim * 0.78);
    }
    throw new Error('Logo image exceeds the safe Firestore size limit (200 KB).');
  } finally {
    bitmap.close();
  }
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

export interface ParsedSheetData {
  events: Array<{ title: string; date: string; time: string; details: string }>;
  announcements: Array<{ title: string; body: string; tone: 'green' | 'red' }>;
}

export async function fetchGoogleSheetsCsv(rawUrl: string): Promise<ParsedSheetData> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Please enter a published Google Sheets CSV URL.');
  }
  const parsedUrl = new URL(trimmed);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    throw new Error('CSV URL must use http or https.');
  }
  parsedUrl.searchParams.set('_cb', String(Date.now()));

  const response = await fetch(parsedUrl.toString(), { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`CSV request failed with HTTP ${response.status}.`);
  }

  const csvText = await response.text();
  const rows = parseCsvRows(csvText).filter((r) => r.some((cell) => cell.length > 0));
  if (rows.length < 2) {
    throw new Error('CSV file must include a header row and at least one data row.');
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const idx = (...candidates: string[]) =>
    headers.findIndex((header) => candidates.some((word) => header.includes(word)));

  const iType = idx('type', 'category');
  const iTitle = idx('title', 'name', 'event', 'subject');
  const iDate = idx('date');
  const iTime = idx('time');
  const iDetails = idx('detail', 'desc', 'note', 'body', 'info');
  const iTone = idx('tone', 'priority');

  const events: ParsedSheetData['events'] = [];
  const announcements: ParsedSheetData['announcements'] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const title = (iTitle >= 0 ? cols[iTitle] : cols[0] || '').trim().slice(0, FIELD_LIMITS.TITLE_MAX);
    if (!title) continue;

    const typeVal = (iType >= 0 ? cols[iType] : '').toLowerCase();
    const dateVal = (iDate >= 0 ? cols[iDate] : '').trim();
    const timeVal = (iTime >= 0 ? cols[iTime] : '').trim().slice(0, 10);
    const detailsVal = (iDetails >= 0 ? cols[iDetails] : '').trim();
    const toneRaw = (iTone >= 0 ? cols[iTone] : '').toLowerCase();

    if (typeVal.includes('ann') || (!dateVal && !typeVal.includes('event'))) {
      announcements.push({
        title,
        body: detailsVal.slice(0, FIELD_LIMITS.BODY_MAX),
        tone: toneRaw.includes('red') || toneRaw.includes('urgent') || toneRaw.includes('priority') ? 'red' : 'green',
      });
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      events.push({
        title,
        date: dateVal,
        time: timeVal,
        details: detailsVal.slice(0, FIELD_LIMITS.DETAILS_MAX),
      });
    }
  }

  return { events, announcements };
}
