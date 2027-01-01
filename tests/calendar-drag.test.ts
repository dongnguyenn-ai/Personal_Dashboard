import { describe, expect, it } from 'vitest';
import {
  computeDragCreateRange,
  computeDraggedEventRange,
  formatReminderOffset,
  getDueEventReminders,
  parseFlexibleTimeInput,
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

  it('phân tích linh hoạt giờ gõ từ bàn phím', () => {
    expect(parseFlexibleTimeInput('9:30')).toEqual({ hours: 9, minutes: 30 });
    expect(parseFlexibleTimeInput('1430')).toEqual({ hours: 14, minutes: 30 });
    expect(parseFlexibleTimeInput('9h15')).toEqual({ hours: 9, minutes: 15 });
    expect(parseFlexibleTimeInput('8')).toEqual({ hours: 8, minutes: 0 });
    expect(parseFlexibleTimeInput('25:00')).toBeNull();
  });

  it('tạo nhanh sự kiện theo mốc 0/15/30/45 phút khi kéo xuống hoặc kéo lên', () => {
    const day = new Date(2027, 0, 5);
    const clickOnly = computeDragCreateRange(day, 9 * 60 + 22, 9 * 60 + 22, false);
    expect(new Date(clickOnly.start_at).getHours()).toBe(9);
    expect(new Date(clickOnly.start_at).getMinutes()).toBe(15);
    expect(new Date(clickOnly.end_at).getHours()).toBe(10);
    expect(new Date(clickOnly.end_at).getMinutes()).toBe(15);

    const dragUp = computeDragCreateRange(day, 10 * 60 + 30, 9 * 60 + 14, true);
    expect(new Date(dragUp.start_at).getHours()).toBe(9);
    expect(new Date(dragUp.start_at).getMinutes()).toBe(15);
    expect(new Date(dragUp.end_at).getHours()).toBe(10);
    expect(new Date(dragUp.end_at).getMinutes()).toBe(30);
  });
});
