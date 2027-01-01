import type { CalendarEvent } from '@/types/database';

export function snapMinutes(minutes: number, step = 15): number {
  if (step <= 0) return minutes;
  return Math.round(minutes / step) * step;
}

/**
 * Tính lại khoảng thời gian start_at/end_at khi kéo di chuyển hoặc kéo đổi độ dài sự kiện.
 */
export function computeDraggedEventRange(
  startIso: string,
  endIso: string,
  mode: 'move' | 'resize',
  deltaMinutes: number,
  deltaDays = 0
): { start_at: string; end_at: string } {
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  const snappedMins = snapMinutes(deltaMinutes, 15);

  if (mode === 'move') {
    const shiftMs = (deltaDays * 1440 + snappedMins) * 60_000;
    return {
      start_at: new Date(startMs + shiftMs).toISOString(),
      end_at: new Date(endMs + shiftMs).toISOString(),
    };
  }

  const nextEndMs = Math.max(startMs + 15 * 60_000, endMs + snappedMins * 60_000);
  return {
    start_at: new Date(startMs).toISOString(),
    end_at: new Date(nextEndMs).toISOString(),
  };
}

export const REMINDER_PRESETS: Array<{ minutes: number; label: string }> = [
  { minutes: 10, label: '10 phút' },
  { minutes: 30, label: '30 phút' },
  { minutes: 60, label: '1 giờ' },
  { minutes: 1440, label: '1 ngày' },
  { minutes: 2880, label: '2 ngày' },
  { minutes: 10080, label: '1 tuần' },
];

export function formatReminderOffset(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m === 0) return 'Đúng giờ';
  const parts: string[] = [];
  let rem = m;
  const weeks = Math.floor(rem / 10080);
  if (weeks > 0) {
    parts.push(`${weeks} tuần`);
    rem %= 10080;
  }
  const days = Math.floor(rem / 1440);
  if (days > 0) {
    parts.push(`${days} ngày`);
    rem %= 1440;
  }
  const hours = Math.floor(rem / 60);
  if (hours > 0) {
    parts.push(`${hours} giờ`);
    rem %= 60;
  }
  if (rem > 0) {
    parts.push(`${rem} phút`);
  }
  return `Trước ${parts.join(' ')}`;
}

export interface DueEventReminder {
  key: string;
  event: CalendarEvent;
  offsetMinutes: number;
  triggerAtMs: number;
}

/**
 * Tìm các thông báo sự kiện đã đến giờ nhắc (trong cửa sổ từ lúc kích hoạt đến sau khi bắt đầu 60 phút).
 */
export function getDueEventReminders(
  events: CalendarEvent[],
  nowMs: number,
  dismissedKeys: Set<string>
): DueEventReminder[] {
  const due: DueEventReminder[] = [];
  for (const ev of events) {
    const reminders = ev.reminders;
    if (!reminders || reminders.length === 0) continue;
    const startMs = new Date(ev.start_at).getTime();
    if (Number.isNaN(startMs)) continue;
    for (const offset of reminders) {
      const triggerAtMs = startMs - offset * 60_000;
      const key = `${ev.id}:${offset}:${ev.start_at}`;
      if (dismissedKeys.has(key)) continue;
      if (triggerAtMs <= nowMs && nowMs <= startMs + 60 * 60_000) {
        due.push({ key, event: ev, offsetMinutes: offset, triggerAtMs });
      }
    }
  }
  return due.sort((a, b) => b.triggerAtMs - a.triggerAtMs);
}

/**
 * Định dạng số phút trong ngày (0..1440) thành chuỗi HH:MM.
 */
export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Phân tích chuỗi giờ người dùng gõ từ bàn phím: "9:30", "09:30", "1430", "9h15", "9".
 */
export function parseFlexibleTimeInput(
  raw: string
): { hours: number; minutes: number } | null {
  const trimmed = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!trimmed) return null;

  // Hỗ trợ 9:30, 09:30, 9h30, 9.30
  const sepMatch = trimmed.match(/^(\d{1,2})[:h.](\d{1,2})$/);
  if (sepMatch) {
    const h = Number(sepMatch[1]);
    const m = Number(sepMatch[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return { hours: h, minutes: m };
    return null;
  }

  // Hỗ trợ 1430, 930, 9
  const digitsMatch = trimmed.match(/^(\d{1,4})$/);
  if (digitsMatch) {
    const d = digitsMatch[1];
    if (d.length <= 2) {
      const h = Number(d);
      if (h >= 0 && h <= 23) return { hours: h, minutes: 0 };
      return null;
    }
    const h = Number(d.slice(0, d.length - 2));
    const m = Number(d.slice(d.length - 2));
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return { hours: h, minutes: m };
  }

  return null;
}

/**
 * Tính khoảng thời gian start_at/end_at khi kéo chuột tạo sự kiện mới trên lưới lịch (bám mốc 0/15/30/45 phút).
 */
export function computeDragCreateRange(
  day: Date,
  anchorMin: number,
  currentMin: number,
  dragged: boolean
): { start_at: string; end_at: string } {
  const baseYear = day.getFullYear();
  const baseMonth = day.getMonth();
  const baseDate = day.getDate();

  const snappedAnchor = Math.max(0, Math.min(1425, Math.floor(anchorMin / 15) * 15));
  if (!dragged) {
    const start = new Date(baseYear, baseMonth, baseDate, 0, snappedAnchor, 0, 0);
    const end = new Date(
      baseYear,
      baseMonth,
      baseDate,
      0,
      Math.min(1439, snappedAnchor + 60),
      0,
      0
    );
    return { start_at: start.toISOString(), end_at: end.toISOString() };
  }

  const snappedCurrent = Math.max(0, Math.min(1440, Math.round(currentMin / 15) * 15));
  const rawStart = Math.min(snappedAnchor, snappedCurrent);
  let rawEnd = Math.max(snappedAnchor, snappedCurrent);
  if (rawEnd - rawStart < 15) rawEnd = Math.min(1439, rawStart + 15);
  else if (rawEnd >= 1440) rawEnd = 1439;

  const start = new Date(baseYear, baseMonth, baseDate, 0, rawStart, 0, 0);
  const end = new Date(baseYear, baseMonth, baseDate, 0, rawEnd, 0, 0);
  return { start_at: start.toISOString(), end_at: end.toISOString() };
}
