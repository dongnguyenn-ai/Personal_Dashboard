import { addDays, addMonths, addYears, startOfWeek } from 'date-fns';
import type { CalendarEvent, RecurrenceFrequency } from '@/types/database';
import { formatLocalDateStr } from '@/lib/utils';

export const RECURRENCE_LABELS: Record<RecurrenceFrequency, string> = {
  none: 'Không lặp',
  daily: 'Hằng ngày',
  weekly: 'Hằng tuần',
  monthly: 'Hằng tháng',
  yearly: 'Hằng năm',
  custom: 'Tùy chỉnh...',
};

function resolveUnit(
  frequency: RecurrenceFrequency,
  unit?: 'day' | 'week' | 'month' | 'year'
): 'day' | 'week' | 'month' | 'year' {
  if (frequency === 'custom' && unit) return unit;
  if (frequency === 'weekly') return 'week';
  if (frequency === 'monthly') return 'month';
  if (frequency === 'yearly') return 'year';
  return 'day';
}

function advanceByUnit(
  base: Date,
  unit: 'day' | 'week' | 'month' | 'year',
  step: number
): Date {
  switch (unit) {
    case 'week':
      return addDays(base, step * 7);
    case 'month':
      return addMonths(base, step);
    case 'year':
      return addYears(base, step);
    case 'day':
    default:
      return addDays(base, step);
  }
}

/**
 * Mở rộng các sự kiện có thiết lập lặp lại (kể cả tùy chỉnh thứ trong tuần, số lần lặp, ngày dừng)
 * thành các lần xuất hiện nằm trong [rangeStart, rangeEnd].
 */
export function expandRecurringEventsForRange(
  events: CalendarEvent[],
  rangeStart: Date,
  rangeEnd: Date
): CalendarEvent[] {
  const result: CalendarEvent[] = [];
  const startMsLimit = rangeStart.getTime();
  const endMsLimit = rangeEnd.getTime();

  for (const ev of events) {
    const rec = ev.recurrence;
    if (!rec || rec.frequency === 'none') {
      result.push(ev);
      continue;
    }

    const masterStart = new Date(ev.start_at);
    const masterEnd = new Date(ev.end_at);
    const durationMs = Math.max(15 * 60_000, masterEnd.getTime() - masterStart.getTime());
    const interval = Math.max(1, Math.round(rec.interval ?? 1));
    const unit = resolveUnit(rec.frequency, rec.unit);
    const endMode = rec.endMode ?? (rec.until ? 'until' : rec.count ? 'count' : 'never');
    const untilMs =
      endMode === 'until' && rec.until
        ? new Date(`${rec.until}T23:59:59.999`).getTime()
        : Number.POSITIVE_INFINITY;
    const maxCount =
      endMode === 'count' && rec.count && rec.count > 0
        ? Math.round(rec.count)
        : Number.POSITIVE_INFINITY;

    const pushOccurrence = (occStart: Date, emittedIndex: number) => {
      const occStartMs = occStart.getTime();
      const occEndMs = occStartMs + durationMs;
      if (occEndMs < startMsLimit || occStartMs > endMsLimit) return;
      if (emittedIndex === 0 && occStartMs === masterStart.getTime()) {
        result.push(ev);
      } else {
        const dateKey = formatLocalDateStr(occStart);
        result.push({
          ...ev,
          id: `${ev.id}__occ__${dateKey}`,
          recurrence_master_id: ev.id,
          start_at: occStart.toISOString(),
          end_at: new Date(occEndMs).toISOString(),
        });
      }
    };

    const hasWeekdays =
      unit === 'week' && Array.isArray(rec.weekdays) && rec.weekdays.length > 0;

    if (hasWeekdays) {
      const weekdaySet = new Set(rec.weekdays!.filter((d) => d >= 0 && d <= 6));
      const baseWeekStart = startOfWeek(masterStart, { weekStartsOn: 1 });
      let emitted = 0;

      for (let weekIdx = 0; weekIdx < 200; weekIdx += 1) {
        const weekMonday = addDays(baseWeekStart, weekIdx * interval * 7);
        if (weekMonday.getTime() > endMsLimit || weekMonday.getTime() > untilMs) break;
        if (emitted >= maxCount) break;

        for (let offset = 0; offset < 7; offset += 1) {
          const candidateDay = addDays(weekMonday, offset);
          const candidate = new Date(
            candidateDay.getFullYear(),
            candidateDay.getMonth(),
            candidateDay.getDate(),
            masterStart.getHours(),
            masterStart.getMinutes(),
            masterStart.getSeconds(),
            0
          );
          if (candidate.getTime() < masterStart.getTime() - 1000) continue;
          if (!weekdaySet.has(candidate.getDay())) continue;
          if (candidate.getTime() > untilMs || candidate.getTime() > endMsLimit) break;
          if (emitted >= maxCount) break;

          pushOccurrence(candidate, emitted);
          emitted += 1;
        }
      }
      continue;
    }

    let emitted = 0;
    const maxIterations = 400;
    for (let i = 0; i < maxIterations; i += 1) {
      if (emitted >= maxCount) break;
      const occStart = i === 0 ? masterStart : advanceByUnit(masterStart, unit, i * interval);
      const occStartMs = occStart.getTime();
      if (occStartMs > endMsLimit || occStartMs > untilMs) break;
      pushOccurrence(occStart, emitted);
      emitted += 1;
    }
  }

  return result;
}
