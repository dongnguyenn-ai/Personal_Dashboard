import type { CalendarEvent, Habit, PageBackground } from '@/types/database';
import { createDefaultLinkedHabits } from '@/lib/domain/habit-analytics';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value));
}

export interface PageBackgroundRow {
  pathname: string;
  kind: string;
  value: string;
  overlay_opacity: number | string;
}

export function mapPageBackgroundRowsToRecord(
  rows: PageBackgroundRow[]
): Record<string, PageBackground> {
  const result: Record<string, PageBackground> = {};
  for (const row of rows) {
    if (!row.pathname || !row.value) continue;
    const kind = row.kind === 'gradient' ? 'gradient' : 'image';
    const rawOpacity = Number(row.overlay_opacity);
    const overlayOpacity = Number.isFinite(rawOpacity)
      ? Math.max(0.35, Math.min(0.9, rawOpacity))
      : 0.65;
    result[row.pathname] = {
      kind,
      value: row.value,
      overlayOpacity,
    };
  }
  return result;
}

export function normalizeCalendarEventRow(row: CalendarEvent): CalendarEvent {
  const reminders = Array.isArray(row.reminders)
    ? row.reminders
        .map((m) => Number(m))
        .filter((m) => Number.isFinite(m) && m >= 0)
    : [];
  return {
    ...row,
    icon: row.icon ?? null,
    color: row.color ?? null,
    reminders,
  };
}

/**
 * Tạo 3 thói quen liên kết Lịch mặc định với UUID mới để không trùng khóa chính giữa các tài khoản Supabase.
 */
export function buildSupabaseDefaultHabits(generateUuid: () => string): Habit[] {
  return createDefaultLinkedHabits().map((habit) => ({
    ...habit,
    id: generateUuid(),
  }));
}
