import { addDays, addMonths, addYears } from 'date-fns';
import type { CalendarEvent, RecurrenceFrequency } from '@/types/database';
import { formatLocalDateStr } from '@/lib/utils';

export const RECURRENCE_LABELS: Record<RecurrenceFrequency, string> = {
  none: 'Không lặp',
  daily: 'Hằng ngày',
  weekly: 'Hằng tuần',
  monthly: 'Hằng tháng',
  yearly: 'Hằng năm',
};

function advanceDate(base: Date, frequency: RecurrenceFrequency, step: number): Date {
  switch (frequency) {
    case 'daily':
      return addDays(base, step);
    case 'weekly':
      return addDays(base, step * 7);
    case 'monthly':
      return addMonths(base, step);
    case 'yearly':
      return addYears(base, step);
    default:
      return base;
  }
}

/**
 * Mở rộng các sự kiện có thiết lập lặp lại (ngày/tuần/tháng/năm) thành các lần xuất hiện trong khoảng [rangeStart, rangeEnd].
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
    const untilMs = rec.until
      ? new Date(`${rec.until}T23:59:59.999`).getTime()
      : Number.POSITIVE_INFINITY;

    const maxIterations = 400;
    for (let i = 0; i < maxIterations; i += 1) {
      const occStart = i === 0 ? masterStart : advanceDate(masterStart, rec.frequency, i * interval);
      const occStartMs = occStart.getTime();
      if (occStartMs > endMsLimit || occStartMs > untilMs) break;

      const occEndMs = occStartMs + durationMs;
      if (occEndMs >= startMsLimit) {
        if (i === 0) {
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
      }
    }
  }

  return result;
}
