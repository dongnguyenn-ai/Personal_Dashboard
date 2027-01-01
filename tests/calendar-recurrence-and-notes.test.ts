import { describe, expect, it } from 'vitest';
import { expandRecurringEventsForRange } from '@/lib/domain/calendar-recurrence';
import { stripNoteFormatting } from '@/components/ui/RichNoteEditor';
import { getEventTypeConfig } from '@/lib/utils';
import type { CalendarEvent } from '@/types/database';

function makeEvent(overrides: Partial<CalendarEvent>): CalendarEvent {
  return {
    id: 'ev-1',
    title: 'Họp tuần',
    event_type: 'work',
    start_at: new Date(2027, 0, 1, 9, 0).toISOString(),
    end_at: new Date(2027, 0, 1, 10, 0).toISOString(),
    journal_note: '',
    cost_amount: 0,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('Lặp lại sự kiện, loại tùy chỉnh & ghi chú định dạng', () => {
  it('mở rộng đúng sự kiện lặp hằng ngày và dừng ở mốc until', () => {
    const ev = makeEvent({
      recurrence: { frequency: 'daily', interval: 1, until: '2027-01-03' },
    });
    const list = expandRecurringEventsForRange(
      [ev],
      new Date(2027, 0, 1, 0, 0),
      new Date(2027, 0, 10, 23, 59)
    );
    expect(list).toHaveLength(3);
    expect(list[0].recurrence_master_id).toBeUndefined();
    expect(list[1].recurrence_master_id).toBe('ev-1');
    expect(list[2].id).toContain('__occ__2027-01-03');
  });

  it('mở rộng đúng sự kiện lặp hằng tuần trong phạm vi xem', () => {
    const ev = makeEvent({
      recurrence: { frequency: 'weekly', interval: 1 },
    });
    const list = expandRecurringEventsForRange(
      [ev],
      new Date(2027, 0, 1, 0, 0),
      new Date(2027, 0, 20, 23, 59)
    );
    expect(list).toHaveLength(3);
  });

  it('bỏ ký hiệu định dạng markdown khi hiển thị xem trước trên lịch', () => {
    expect(
      stripNoteFormatting('**Quan trọng**: xem [tài liệu](https://example.com) và *ghi chú*\n- Mục 1')
    ).toBe('Quan trọng: xem tài liệu và ghi chú\n• Mục 1');
  });

  it('lấy đúng cấu hình cho loại sự kiện có sẵn mới và loại tự tạo', () => {
    expect(getEventTypeConfig('entertainment').label).toBe('Giải trí');
    expect(getEventTypeConfig('personal').label).toBe('Cá nhân');
    const custom = getEventTypeConfig('custom_family', [
      { id: 'custom_family', label: 'Gia đình', color: '#ec4899', defaultMinutes: 120, hasCost: true },
    ]);
    expect(custom.label).toBe('Gia đình');
    expect(custom.hex).toBe('#ec4899');
    expect(custom.isCustom).toBe(true);
  });
});
