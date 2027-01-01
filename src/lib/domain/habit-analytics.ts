import type {
  CalendarEvent,
  Habit,
  HabitLog,
  UserProfile,
  WaterLog,
} from '@/types/database';
import { computeWakeDate, classifySleepQuality } from '@/lib/domain/sleep-classifier';
import { formatLocalDateStr } from '@/lib/utils';

export function createDefaultLinkedHabits(): Habit[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'habit-water',
      name: 'Uống đủ nước',
      icon: 'droplets',
      color: '#0ea5e9',
      weekly_target: 7,
      linked_source: 'water_goal',
      created_at: nowIso,
    },
    {
      id: 'habit-meditation',
      name: 'Tập thiền',
      icon: 'leaf',
      color: '#10b981',
      weekly_target: 7,
      linked_source: 'meditation',
      created_at: nowIso,
    },
    {
      id: 'habit-sleep-early',
      name: 'Ngủ sớm',
      icon: 'moon',
      color: '#6366f1',
      weekly_target: 7,
      linked_source: 'sleep_early',
      created_at: nowIso,
    },
  ];
}

export function formatHabitFrequency(weeklyTarget: number): string {
  const n = Math.max(1, Math.min(7, Math.round(weeklyTarget)));
  if (n === 7) return 'Hằng ngày';
  return `${n} ngày/tuần`;
}

export interface HabitCompletionStatus {
  completed: boolean;
  source: 'calendar' | 'manual' | 'none';
}

function checkCalendarLinkedSource(
  habit: Habit,
  dateStr: string,
  events: CalendarEvent[],
  waterLogs: WaterLog[],
  profile: Pick<UserProfile, 'daily_water_goal_ml' | 'target_bedtime' | 'target_sleep_hours'>
): boolean {
  if (!habit.linked_source) return false;
  if (habit.linked_source === 'water_goal') {
    const totalMl = waterLogs
      .filter((w) => w.log_date === dateStr)
      .reduce((sum, w) => sum + w.volume_ml, 0);
    return totalMl >= profile.daily_water_goal_ml;
  }
  if (habit.linked_source === 'meditation') {
    return events.some(
      (ev) =>
        ev.event_type === 'meditation' &&
        formatLocalDateStr(new Date(ev.start_at)) === dateStr
    );
  }
  if (habit.linked_source === 'sleep_early') {
    return events.some((ev) => {
      if (ev.event_type !== 'sleep') return false;
      const wakeDate = ev.sleep?.wake_date || computeWakeDate(ev.end_at);
      if (wakeDate !== dateStr) return false;
      const quality =
        ev.sleep?.quality_label ??
        classifySleepQuality(
          ev.start_at,
          ev.end_at,
          profile.target_bedtime,
          profile.target_sleep_hours
        );
      return quality === 'on_time_enough' || quality === 'on_time_short';
    });
  }
  return false;
}

/**
 * Xác định một thói quen đã hoàn thành trong ngày dateStr hay chưa.
 * Ưu tiên bản ghi tick thủ công (kể cả khi bỏ tick) trước khi tự động kiểm tra dữ liệu Lịch trung tâm.
 */
export function isHabitCompletedOnDate(
  habit: Habit,
  dateStr: string,
  habitLogs: HabitLog[],
  events: CalendarEvent[],
  waterLogs: WaterLog[],
  profile: Pick<UserProfile, 'daily_water_goal_ml' | 'target_bedtime' | 'target_sleep_hours'>
): HabitCompletionStatus {
  const calendarMatched = checkCalendarLinkedSource(habit, dateStr, events, waterLogs, profile);
  const explicitLog = habitLogs.find(
    (log) => log.habit_id === habit.id && log.log_date === dateStr
  );

  if (explicitLog) {
    if (!explicitLog.completed) {
      return { completed: false, source: 'none' };
    }
    return { completed: true, source: calendarMatched ? 'calendar' : 'manual' };
  }

  if (calendarMatched) {
    return { completed: true, source: 'calendar' };
  }

  return { completed: false, source: 'none' };
}

export interface WeeklyHabitStat {
  habitId: string;
  name: string;
  color: string;
  icon: string;
  completedDays: number;
  targetDays: number;
  percent: number;
}

/**
 * Tính phần trăm hoàn thành trong tuần của từng thói quen để vẽ biểu đồ cột ngang.
 */
export function computeWeeklyHabitPercentages(
  habits: Habit[],
  weekDateStrs: string[],
  habitLogs: HabitLog[],
  events: CalendarEvent[],
  waterLogs: WaterLog[],
  profile: Pick<UserProfile, 'daily_water_goal_ml' | 'target_bedtime' | 'target_sleep_hours'>
): WeeklyHabitStat[] {
  return habits.map((habit) => {
    const targetDays = Math.max(1, Math.min(7, habit.weekly_target));
    const completedDays = weekDateStrs.filter(
      (dateStr) =>
        isHabitCompletedOnDate(habit, dateStr, habitLogs, events, waterLogs, profile).completed
    ).length;
    const percent = Math.min(100, Math.round((completedDays / targetDays) * 100));
    return {
      habitId: habit.id,
      name: habit.name,
      color: habit.color,
      icon: habit.icon,
      completedDays,
      targetDays,
      percent,
    };
  });
}

export interface MonthlyHabitPoint {
  day: string;
  dateStr: string;
  completedCount: number;
  totalHabits: number;
  percent: number;
}

/**
 * Tính tỷ lệ phần trăm hoàn thành thói quen theo từng ngày trong tháng để vẽ biểu đồ đường.
 */
export function computeMonthlyCompletionTrend(
  habits: Habit[],
  year: number,
  monthIndex0: number,
  habitLogs: HabitLog[],
  events: CalendarEvent[],
  waterLogs: WaterLog[],
  profile: Pick<UserProfile, 'daily_water_goal_ml' | 'target_bedtime' | 'target_sleep_hours'>
): MonthlyHabitPoint[] {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const totalHabits = habits.length;
  const points: MonthlyHabitPoint[] = [];

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateStr = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const completedCount = habits.filter(
      (h) => isHabitCompletedOnDate(h, dateStr, habitLogs, events, waterLogs, profile).completed
    ).length;
    const percent = totalHabits === 0 ? 0 : Math.round((completedCount / totalHabits) * 100);
    points.push({
      day: String(d),
      dateStr,
      completedCount,
      totalHabits,
      percent,
    });
  }

  return points;
}

export interface HabitHeatmapCell {
  count: number;
  total: number;
  percent: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Tạo dữ liệu bản đồ nhiệt 1 năm (mức 0–4 kiểu GitHub contribution).
 */
export function computeYearlyHabitHeatmap(
  habits: Habit[],
  year: number,
  habitLogs: HabitLog[],
  events: CalendarEvent[],
  waterLogs: WaterLog[],
  profile: Pick<UserProfile, 'daily_water_goal_ml' | 'target_bedtime' | 'target_sleep_hours'>,
  filterHabitId?: string | null
): Map<string, HabitHeatmapCell> {
  const targetHabits = filterHabitId
    ? habits.filter((h) => h.id === filterHabitId)
    : habits;
  const total = targetHabits.length;
  const map = new Map<string, HabitHeatmapCell>();

  const cursor = new Date(year, 0, 1);
  while (cursor.getFullYear() === year) {
    const dateStr = formatLocalDateStr(cursor);
    const count =
      total === 0
        ? 0
        : targetHabits.filter(
            (h) =>
              isHabitCompletedOnDate(h, dateStr, habitLogs, events, waterLogs, profile).completed
          ).length;
    const percent = total === 0 ? 0 : Math.round((count / total) * 100);
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (percent > 0 && percent <= 25) level = 1;
    else if (percent > 25 && percent <= 50) level = 2;
    else if (percent > 50 && percent <= 75) level = 3;
    else if (percent > 75) level = 4;

    map.set(dateStr, { count, total, percent, level });
    cursor.setDate(cursor.getDate() + 1);
  }

  return map;
}
