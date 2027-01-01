import { describe, expect, it } from 'vitest';
import {
  buildEventMetadata,
  buildSupabaseDefaultHabits,
  fetchAllPagedRows,
  isUuid,
  mapPageBackgroundRowsToRecord,
  normalizeCalendarEventRow,
  normalizeTransactionRow,
  normalizeWaterLogRow,
  toUuidOrNull,
} from '@/lib/supabase/mappers';
import type { CalendarEvent, Transaction, WaterLog } from '@/types/database';

describe('Bộ chuyển đổi dữ liệu đồng bộ Supabase', () => {
  it('nhận diện đúng định dạng UUID và lọc khóa ngoại', () => {
    expect(isUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isUuid('habit-water')).toBe(false);
    expect(isUuid('ev-med-today')).toBe(false);
    expect(isUuid(null)).toBe(false);
    expect(toUuidOrNull('550e8400-e29b-41d4-a716-446655440000')).toBe(
      '550e8400-e29b-41d4-a716-446655440000'
    );
    expect(toUuidOrNull('fcat-food')).toBeNull();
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

  it('chuẩn hóa icon, color, reminders và metadata (ngủ/ăn/tập/task liên kết)', () => {
    const raw = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Ngủ đêm',
      event_type: 'sleep',
      start_at: '2027-01-01T16:00:00.000Z',
      end_at: '2027-01-02T00:00:00.000Z',
      journal_note: '',
      cost_amount: '45000',
      reminders: [10, '60', -5, 'abc'],
      metadata: {
        sleep: { wake_date: '2027-01-02', quality_label: 'on_time_enough' },
        linked_task_ids: ['t-1'],
      },
      created_at: '',
      updated_at: '',
    } as unknown as CalendarEvent;

    const normalized = normalizeCalendarEventRow(raw);
    expect(normalized.cost_amount).toBe(45000);
    expect(normalized.icon).toBeNull();
    expect(normalized.color).toBeNull();
    expect(normalized.reminders).toEqual([10, 60]);
    expect(normalized.sleep).toEqual({
      wake_date: '2027-01-02',
      quality_label: 'on_time_enough',
    });
    expect(normalized.linked_task_ids).toEqual(['t-1']);

    expect(buildEventMetadata(normalized)).toEqual({
      sleep: { wake_date: '2027-01-02', quality_label: 'on_time_enough' },
      linked_task_ids: ['t-1'],
    });
  });

  it('ép kiểu số cho giao dịch và nước uống từ Postgres numeric', () => {
    const tx = normalizeTransactionRow({
      id: '1',
      type: 'expense',
      title: 'Phở',
      amount: '50000',
      occurred_on: '2027-01-01',
      category_id: null,
      note: '',
      created_at: '',
      updated_at: '',
    } as unknown as Transaction);
    expect(tx.amount).toBe(50000);

    const w = normalizeWaterLogRow({
      id: '2',
      log_date: '2027-01-01',
      drink_type: 'Sữa',
      volume_ml: '250',
      calories_kcal: '135.5',
      sugar_g: '12.2',
      cost_amount: '15000',
      note: '',
      is_ai_estimated: false,
      created_at: '',
    } as unknown as WaterLog);
    expect(w.volume_ml).toBe(250);
    expect(w.calories_kcal).toBe(135.5);
    expect(w.sugar_g).toBe(12.2);
    expect(w.cost_amount).toBe(15000);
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

  it('tải phân trang fetchAllPagedRows vượt giới hạn 1.000 dòng và báo lỗi đúng', async () => {
    const partial = await fetchAllPagedRows(
      async (from, to) => ({ data: [{ id: 1, from, to }], error: null }),
      1000
    );
    expect(partial.error).toBeNull();
    expect(partial.data).toHaveLength(1);

    const dataset = Array.from({ length: 1017 }, (_, i) => i + 1);
    const calls: Array<[number, number]> = [];
    const paged = await fetchAllPagedRows(async (from, to) => {
      calls.push([from, to]);
      return { data: dataset.slice(from, to + 1), error: null };
    }, 1000);
    expect(paged.error).toBeNull();
    expect(paged.data).toHaveLength(1017);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
    ]);

    const failed = await fetchAllPagedRows(async (from, to) => {
      if (from === 0) return { data: dataset.slice(from, to + 1), error: null };
      return { data: null, error: { message: 'Lỗi mạng trang 2' } };
    }, 1000);
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toBe('Lỗi mạng trang 2');
  });
});
