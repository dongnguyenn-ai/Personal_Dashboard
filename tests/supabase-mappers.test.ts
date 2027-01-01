import { describe, expect, it } from 'vitest';
import {
  buildSupabaseDefaultHabits,
  isUuid,
  mapPageBackgroundRowsToRecord,
  normalizeCalendarEventRow,
} from '@/lib/supabase/mappers';
import type { CalendarEvent } from '@/types/database';

describe('Bộ chuyển đổi dữ liệu đồng bộ Supabase', () => {
  it('nhận diện đúng định dạng UUID', () => {
    expect(isUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isUuid('habit-water')).toBe(false);
    expect(isUuid('ev-med-today')).toBe(false);
    expect(isUuid(null)).toBe(false);
  });

  it('chuyển đổi bảng page_backgrounds và kẹp độ phủ vào khoảng [0.35, 0.9]', () => {
    const mapped = mapPageBackgroundRowsToRecord([
      {
        pathname: '/',
        kind: 'image',
        value: 'https://example.com/bg.jpg',
        overlay_opacity: '0.75',
      },
      {
        pathname: '/habits',
        kind: 'gradient',
        value: 'linear-gradient(135deg, #fff, #eee)',
        overlay_opacity: 1.5,
      },
      {
        pathname: '/sleep',
        kind: 'invalid',
        value: 'https://example.com/s.jpg',
        overlay_opacity: Number.NaN,
      },
    ]);
    expect(mapped['/']).toEqual({
      kind: 'image',
      value: 'https://example.com/bg.jpg',
      overlayOpacity: 0.75,
    });
    expect(mapped['/habits'].overlayOpacity).toBe(0.9);
    expect(mapped['/sleep']).toEqual({
      kind: 'image',
      value: 'https://example.com/s.jpg',
      overlayOpacity: 0.65,
    });
  });

  it('chuẩn hóa icon, color và mảng reminders của sự kiện Lịch', () => {
    const raw = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Học bài',
      event_type: 'self_study',
      start_at: '2027-01-01T08:00:00.000Z',
      end_at: '2027-01-01T09:00:00.000Z',
      journal_note: '',
      cost_amount: 0,
      reminders: [10, '60', -5, 'abc'],
      created_at: '',
      updated_at: '',
    } as unknown as CalendarEvent;

    const normalized = normalizeCalendarEventRow(raw);
    expect(normalized.icon).toBeNull();
    expect(normalized.color).toBeNull();
    expect(normalized.reminders).toEqual([10, 60]);
  });

  it('tạo 3 thói quen mặc định với UUID riêng biệt cho từng tài khoản', () => {
    let i = 0;
    const fakeUuids = [
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003',
    ];
    const defaults = buildSupabaseDefaultHabits(() => fakeUuids[i++]);
    expect(defaults).toHaveLength(3);
    expect(defaults.map((h) => h.id)).toEqual(fakeUuids);
    expect(defaults.map((h) => h.linked_source)).toEqual([
      'water_goal',
      'meditation',
      'sleep_early',
    ]);
  });
});
