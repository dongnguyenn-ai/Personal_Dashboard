import { describe, expect, it } from 'vitest';
import {
  computeDraggedEventRange,
  formatReminderOffset,
  getDueEventReminders,
  snapMinutes,
} from '@/lib/domain/calendar-drag';
import type { CalendarEvent } from '@/types/database';

describe('Kéo thả sự kiện & thông báo linh hoạt', () => {
  it('làm tròn phút theo bước 15 phút', () => {
    expect(snapMinutes(7, 15)).toBe(0);
    expect(snapMinutes(8, 15)).toBe(15);
    expect(snapMinutes(-22, 15)).toBe(-15);
    expect(snapMinutes(38, 15)).toBe(45);
  });

  it('di chuyển sự kiện sang ngày khác mà vẫn giữ nguyên độ dài', () => {
    const start = '2027-01-05T09:00:00.000Z';
    const end = '2027-01-05T10:30:00.000Z';
    const next = computeDraggedEventRange(start, end, 'move', 32, 2);
    expect(next.start_at).toBe('2027-01-07T09:30:00.000Z');
    expect(next.end_at).toBe('2027-01-07T11:00:00.000Z');
  });

  it('kéo đổi thời lượng sự kiện giữ nguyên tối thiểu 15 phút', () => {
    const start = '2027-01-05T09:00:00.000Z';
    const end = '2027-01-05T10:00:00.000Z';
    const shorter = computeDraggedEventRange(start, end, 'resize', -120, 0);
    expect(shorter.start_at).toBe(start);
    expect(shorter.end_at).toBe('2027-01-05T09:15:00.000Z');

    const longer = computeDraggedEventRange(start, end, 'resize', 45, 0);
    expect(longer.end_at).toBe('2027-01-05T10:45:00.000Z');
  });

  it('định dạng đúng các mốc thông báo phút, giờ, ngày, tuần', () => {
    expect(formatReminderOffset(10)).toBe('Trước 10 phút');
    expect(formatReminderOffset(60)).toBe('Trước 1 giờ');
    expect(formatReminderOffset(1440)).toBe('Trước 1 ngày');
    expect(formatReminderOffset(2880)).toBe('Trước 2 ngày');
    expect(formatReminderOffset(10080)).toBe('Trước 1 tuần');
  });

  it('phát hiện đúng thông báo đến hạn và bỏ qua khóa đã đóng', () => {
    const ev: CalendarEvent = {
      id: 'ev-1',
      title: 'Họp nhóm',
      event_type: 'fixed_schedule',
      start_at: '2027-01-05T10:00:00.000Z',
      end_at: '2027-01-05T11:00:00.000Z',
      journal_note: '',
      cost_amount: 0,
      reminders: [10, 60, 1440],
      created_at: '',
      updated_at: '',
    };
    const nowMs = new Date('2027-01-05T09:52:00.000Z').getTime();
    const due = getDueEventReminders([ev], nowMs, new Set([`ev-1:1440:${ev.start_at}`]));
    expect(due.map((d) => d.offsetMinutes)).toEqual([10, 60]);
  });
});
