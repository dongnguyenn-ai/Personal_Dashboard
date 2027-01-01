import type { CalendarEvent, SleepQuality } from '@/types/database';
import {
  SLEEP_QUALITY_META,
  classifySleepQuality,
  computeWakeDate,
  getSleepDurationHours,
} from '@/lib/domain/sleep-classifier';
import { formatLocalDateStr, formatTimeHHMM } from '@/lib/utils';

export interface SleepDayEntry {
  dateStr: string;
  event: CalendarEvent;
  durationHours: number;
  quality: SleepQuality;
  bedtimeHHMM: string;
  wakeHHMM: string;
}

function toBedtimeScaleMinutes(hours: number, minutes: number): number {
  const total = hours * 60 + minutes;
  return total < 720 ? total + 1440 : total;
}

function formatMinutesAsHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function getSleepQuality(
  ev: CalendarEvent,
  targetBedtime: string,
  targetSleepHours: number
): SleepQuality {
  if (ev.sleep?.quality_label) return ev.sleep.quality_label;
  return classifySleepQuality(ev.start_at, ev.end_at, targetBedtime, targetSleepHours);
}

function getSleepWakeDate(ev: CalendarEvent): string {
  return ev.sleep?.wake_date || computeWakeDate(ev.end_at);
}

/**
 * Tạo bản đồ giấc ngủ theo từng ngày thức dậy trong năm để vẽ bản đồ nhiệt 365 ngày.
 */
export function buildSleepYearData(
  events: CalendarEvent[],
  year: number,
  targetBedtime = '23:30',
  targetSleepHours = 7.5
): Map<string, SleepDayEntry> {
  const map = new Map<string, SleepDayEntry>();
  const prefix = `${year}-`;

  const sleepEvents = events
    .filter((ev) => ev.event_type === 'sleep')
    .sort((a, b) => a.end_at.localeCompare(b.end_at));

  for (const ev of sleepEvents) {
    const wakeDate = getSleepWakeDate(ev);
    if (!wakeDate.startsWith(prefix)) continue;
    const entry: SleepDayEntry = {
      dateStr: wakeDate,
      event: ev,
      durationHours: getSleepDurationHours(ev.start_at, ev.end_at),
      quality: getSleepQuality(ev, targetBedtime, targetSleepHours),
      bedtimeHHMM: formatTimeHHMM(ev.start_at),
      wakeHHMM: formatTimeHHMM(ev.end_at),
    };
    const prev = map.get(wakeDate);
    // Nếu 1 ngày có nhiều bản ghi ngủ, giữ bản ghi dài hơn (giấc ngủ chính)
    if (!prev || entry.durationHours >= prev.durationHours) {
      map.set(wakeDate, entry);
    }
  }

  return map;
}

export interface SleepStats {
  totalLoggedDays: number;
  avgDurationHours: number;
  avgBedtimeHHMM: string;
  avgWakeHHMM: string;
  onTimeEnoughPct: number;
  currentStreak: number;
  distribution: Array<{
    quality: SleepQuality;
    label: string;
    shortLabel: string;
    count: number;
    color: string;
  }>;
  recentSeries: Array<{
    dateStr: string;
    label: string;
    durationHours: number;
    quality: SleepQuality;
    color: string;
    bedtimeHHMM: string;
    wakeHHMM: string;
  }>;
}

function addDaysToDateStr(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta);
  return formatLocalDateStr(dt);
}

/**
 * Tổng hợp các chỉ số bảng điều khiển giấc ngủ (trung bình giờ ngủ/thức qua nửa đêm, chuỗi ngủ chuẩn, phân bố 4 mức).
 */
export function computeSleepStats(
  events: CalendarEvent[],
  targetSleepHours: number,
  targetBedtime: string,
  referenceDateStr: string = formatLocalDateStr(),
  recentDays = 14
): SleepStats {
  const byDate = new Map<string, SleepDayEntry>();
  const sleepEvents = events
    .filter((ev) => ev.event_type === 'sleep')
    .sort((a, b) => a.end_at.localeCompare(b.end_at));

  for (const ev of sleepEvents) {
    const wakeDate = getSleepWakeDate(ev);
    const entry: SleepDayEntry = {
      dateStr: wakeDate,
      event: ev,
      durationHours: getSleepDurationHours(ev.start_at, ev.end_at),
      quality: getSleepQuality(ev, targetBedtime, targetSleepHours),
      bedtimeHHMM: formatTimeHHMM(ev.start_at),
      wakeHHMM: formatTimeHHMM(ev.end_at),
    };
    const prev = byDate.get(wakeDate);
    if (!prev || entry.durationHours >= prev.durationHours) {
      byDate.set(wakeDate, entry);
    }
  }

  const entries = Array.from(byDate.values());
  const count = entries.length;

  const avgDurationHours =
    count === 0
      ? 0
      : Math.round((entries.reduce((s, e) => s + e.durationHours, 0) / count) * 10) / 10;

  let avgBedtimeHHMM = '--:--';
  let avgWakeHHMM = '--:--';
  if (count > 0) {
    const bedSum = entries.reduce((sum, e) => {
      const d = new Date(e.event.start_at);
      return sum + toBedtimeScaleMinutes(d.getHours(), d.getMinutes());
    }, 0);
    avgBedtimeHHMM = formatMinutesAsHHMM(bedSum / count);

    const wakeSum = entries.reduce((sum, e) => {
      const d = new Date(e.event.end_at);
      return sum + d.getHours() * 60 + d.getMinutes();
    }, 0);
    avgWakeHHMM = formatMinutesAsHHMM(wakeSum / count);
  }

  const countsByQuality: Record<SleepQuality, number> = {
    on_time_enough: 0,
    late_enough: 0,
    on_time_short: 0,
    late_short: 0,
  };
  for (const e of entries) {
    countsByQuality[e.quality] += 1;
  }

  const onTimeEnoughPct =
    count === 0 ? 0 : Math.round((countsByQuality.on_time_enough / count) * 100);

  // Chuỗi ngày ngủ chuẩn tính lùi từ hôm nay (hoặc hôm qua nếu hôm nay chưa ghi)
  let streak = 0;
  let cursor = referenceDateStr;
  if (byDate.get(cursor)?.quality !== 'on_time_enough') {
    cursor = addDaysToDateStr(cursor, -1);
  }
  while (byDate.get(cursor)?.quality === 'on_time_enough') {
    streak += 1;
    cursor = addDaysToDateStr(cursor, -1);
  }

  const distribution = (Object.keys(SLEEP_QUALITY_META) as SleepQuality[]).map((q) => ({
    quality: q,
    label: SLEEP_QUALITY_META[q].label,
    shortLabel: SLEEP_QUALITY_META[q].shortLabel,
    count: countsByQuality[q],
    color: SLEEP_QUALITY_META[q].color,
  }));

  const recentSeries: SleepStats['recentSeries'] = [];
  for (let i = recentDays - 1; i >= 0; i -= 1) {
    const dStr = addDaysToDateStr(referenceDateStr, -i);
    const e = byDate.get(dStr);
    const label = `${dStr.slice(8, 10)}/${dStr.slice(5, 7)}`;
    recentSeries.push({
      dateStr: dStr,
      label,
      durationHours: e?.durationHours ?? 0,
      quality: e?.quality ?? 'late_short',
      color: e ? SLEEP_QUALITY_META[e.quality].color : '#cbd5e1',
      bedtimeHHMM: e?.bedtimeHHMM ?? '--:--',
      wakeHHMM: e?.wakeHHMM ?? '--:--',
    });
  }

  return {
    totalLoggedDays: count,
    avgDurationHours,
    avgBedtimeHHMM,
    avgWakeHHMM,
    onTimeEnoughPct,
    currentStreak: streak,
    distribution,
    recentSeries,
  };
}
