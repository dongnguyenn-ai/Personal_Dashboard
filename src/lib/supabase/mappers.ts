import type {
  CalendarEvent,
  EventRecurrence,
  Habit,
  MealDetails,
  PageBackground,
  SleepDetails,
  Transaction,
  UserProfile,
  WaterLog,
  WorkoutDetails,
} from '@/types/database';
import { createDefaultLinkedHabits } from '@/lib/domain/habit-analytics';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): boolean {
  return Boolean(value && UUID_REGEX.test(value));
}

export function toUuidOrNull(value: string | null | undefined): string | null {
  return isUuid(value) ? (value as string) : null;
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

export interface CalendarEventMetadata {
  meal?: MealDetails;
  workout?: WorkoutDetails;
  sleep?: SleepDetails;
  linked_task_ids?: string[];
  location?: string;
  recurrence?: EventRecurrence | null;
  all_day?: boolean;
}

export function buildEventMetadata(ev: CalendarEvent): CalendarEventMetadata {
  const meta: CalendarEventMetadata = {};
  if (ev.meal) meta.meal = ev.meal;
  if (ev.workout) meta.workout = ev.workout;
  if (ev.sleep) meta.sleep = ev.sleep;
  if (Array.isArray(ev.linked_task_ids) && ev.linked_task_ids.length > 0) {
    meta.linked_task_ids = ev.linked_task_ids;
  }
  if (ev.location && ev.location.trim()) {
    meta.location = ev.location.trim();
  }
  if (ev.recurrence && ev.recurrence.frequency !== 'none') {
    meta.recurrence = ev.recurrence;
  }
  if (ev.all_day) {
    meta.all_day = true;
  }
  return meta;
}

export function normalizeCalendarEventRow(
  row: CalendarEvent & { metadata?: CalendarEventMetadata | null }
): CalendarEvent {
  const reminders = Array.isArray(row.reminders)
    ? row.reminders
        .map((m) => Number(m))
        .filter((m) => Number.isFinite(m) && m >= 0)
    : [];
  const meta =
    row.metadata && typeof row.metadata === 'object' ? row.metadata : undefined;
  return {
    ...row,
    cost_amount: Number(row.cost_amount) || 0,
    all_day: row.all_day ?? Boolean(meta?.all_day),
    icon: row.icon ?? null,
    color: row.color ?? null,
    reminders,
    location: row.location ?? meta?.location,
    recurrence: row.recurrence ?? meta?.recurrence ?? null,
    meal: row.meal ?? meta?.meal,
    workout: row.workout ?? meta?.workout,
    sleep: row.sleep ?? meta?.sleep,
    linked_task_ids:
      row.linked_task_ids ??
      (Array.isArray(meta?.linked_task_ids) ? meta.linked_task_ids : undefined),
  };
}

export function normalizeTransactionRow(row: Transaction): Transaction {
  return {
    ...row,
    amount: Number(row.amount) || 0,
  };
}

export function normalizeWaterLogRow(row: WaterLog): WaterLog {
  return {
    ...row,
    volume_ml: Number(row.volume_ml) || 0,
    calories_kcal: Number(row.calories_kcal) || 0,
    sugar_g: Number(row.sugar_g) || 0,
    cost_amount: Number(row.cost_amount) || 0,
  };
}

export function normalizeProfileRow(
  base: UserProfile,
  row: Partial<UserProfile>
): UserProfile {
  return {
    ...base,
    ...row,
    daily_water_goal_ml: Number(row.daily_water_goal_ml) || base.daily_water_goal_ml,
    daily_calorie_goal: Number(row.daily_calorie_goal) || base.daily_calorie_goal,
    daily_sugar_limit_g: Number(row.daily_sugar_limit_g ?? base.daily_sugar_limit_g),
    target_sleep_hours: Number(row.target_sleep_hours) || base.target_sleep_hours,
    stale_task_days: Number(row.stale_task_days) || base.stale_task_days,
    pomodoro_focus_minutes:
      Number(row.pomodoro_focus_minutes) || base.pomodoro_focus_minutes,
    pomodoro_short_break_minutes:
      Number(row.pomodoro_short_break_minutes) || base.pomodoro_short_break_minutes,
    pomodoro_long_break_minutes:
      Number(row.pomodoro_long_break_minutes) || base.pomodoro_long_break_minutes,
    event_type_colors:
      row.event_type_colors && typeof row.event_type_colors === 'object'
        ? { ...row.event_type_colors }
        : base.event_type_colors ?? {},
    event_type_order: Array.isArray(row.event_type_order)
      ? row.event_type_order.filter((item): item is string => typeof item === 'string')
      : base.event_type_order ?? [],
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

/**
 * Tải toàn bộ các dòng từ Supabase qua phân trang range(from, to),
 * tránh giới hạn mặc định 1.000 dòng mỗi truy vấn của PostgREST.
 */
export async function fetchAllPagedRows<T>(
  fetchPage: (
    from: number,
    to: number
  ) => Promise<{ data: T[] | null; error: { message: string } | null }>,
  pageSize = 1000,
  maxPages = 50
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const allRows: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const res = await fetchPage(from, to);
    if (res.error) {
      return { data: null, error: res.error };
    }
    const batch = Array.isArray(res.data) ? res.data : [];
    allRows.push(...batch);
    if (batch.length < pageSize) {
      break;
    }
  }
  return { data: allRows, error: null };
}
