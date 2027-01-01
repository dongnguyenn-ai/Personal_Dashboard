import { describe, expect, it } from 'vitest';
import {
  computeMonthlyCompletionTrend,
  computeWeeklyHabitPercentages,
  createDefaultLinkedHabits,
  isHabitCompletedOnDate,
} from '@/lib/domain/habit-analytics';
import { computeSleepStats } from '@/lib/domain/sleep-analytics';
import type { CalendarEvent, HabitLog, WaterLog } from '@/types/database';

const PROFILE = {
  daily_water_goal_ml: 2000,
  target_bedtime: '23:30',
  target_sleep_hours: 7.5,
};

function makeSleepEvent(
  id: string,
  startIso: string,
  endIso: string,
  wakeDate: string,
  quality: 'on_time_enough' | 'late_enough' | 'on_time_short' | 'late_short'
): CalendarEvent {
  return {
    id,
    title: 'Ngủ',
    event_type: 'sleep',
    start_at: startIso,
    end_at: endIso,
    journal_note: '',
    cost_amount: 0,
    sleep: { wake_date: wakeDate, quality_label: quality },
    created_at: '',
    updated_at: '',
  };
}

describe('Thói quen liên kết Lịch & thống kê Giấc ngủ', () => {
  it('tự động nhận diện 3 thói quen mặc định từ Lịch trung tâm và cho phép bỏ tick thủ công', () => {
    const habits = createDefaultLinkedHabits();
    expect(habits.map((h) => h.linked_source)).toEqual([
      'water_goal',
      'meditation',
      'sleep_early',
    ]);

    const waterLogs: WaterLog[] = [
      {
        id: 'w1',
        log_date: '2027-01-05',
        drink_type: 'Nước lọc',
        volume_ml: 2000,
        calories_kcal: 0,
        sugar_g: 0,
        cost_amount: 0,
        note: '',
        is_ai_estimated: false,
        created_at: '',
      },
    ];
    const events: CalendarEvent[] = [
      {
        id: 'm1',
        title: 'Thiền sáng',
        event_type: 'meditation',
        start_at: new Date(2027, 0, 5, 7, 0).toISOString(),
        end_at: new Date(2027, 0, 5, 7, 15).toISOString(),
        journal_note: '',
        cost_amount: 0,
        created_at: '',
        updated_at: '',
      },
      makeSleepEvent(
        's1',
        new Date(2027, 0, 4, 23, 15).toISOString(),
        new Date(2027, 0, 5, 7, 0).toISOString(),
        '2027-01-05',
        'on_time_enough'
      ),
    ];

    // Cả 3 tự động hoàn thành
    for (const h of habits) {
      const st = isHabitCompletedOnDate(h, '2027-01-05', [], events, waterLogs, PROFILE);
      expect(st).toEqual({ completed: true, source: 'calendar' });
    }

    // Bỏ tick thủ công ghi đè trạng thái từ Lịch
    const overrideLogs: HabitLog[] = [
      { id: 'hl-override', habit_id: 'habit-water', log_date: '2027-01-05', completed: false },
    ];
    expect(
      isHabitCompletedOnDate(habits[0], '2027-01-05', overrideLogs, events, waterLogs, PROFILE)
    ).toEqual({ completed: false, source: 'none' });

    const weekly = computeWeeklyHabitPercentages(
      habits,
      ['2027-01-04', '2027-01-05'],
      overrideLogs,
      events,
      waterLogs,
      PROFILE
    );
    expect(weekly[0].percent).toBe(0);
    expect(weekly[1].percent).toBe(Math.round((1 / 7) * 100));

    const monthly = computeMonthlyCompletionTrend(habits, 2027, 0, [], events, waterLogs, PROFILE);
    expect(monthly).toHaveLength(31);
    expect(monthly[4].percent).toBe(100);
  });

  it('tính giờ đi ngủ trung bình qua nửa đêm và chuỗi ngày ngủ chuẩn chính xác', () => {
    const events: CalendarEvent[] = [
      makeSleepEvent(
        's-1',
        new Date(2027, 0, 3, 23, 30).toISOString(),
        new Date(2027, 0, 4, 7, 30).toISOString(),
        '2027-01-04',
        'on_time_enough'
      ),
      makeSleepEvent(
        's-2',
        new Date(2027, 0, 5, 0, 30).toISOString(),
        new Date(2027, 0, 5, 8, 30).toISOString(),
        '2027-01-05',
        'on_time_enough'
      ),
    ];
    const stats = computeSleepStats(events, 7.5, '23:30', '2027-01-05', 7);
    expect(stats.avgBedtimeHHMM).toBe('00:00');
    expect(stats.avgWakeHHMM).toBe('08:00');
    expect(stats.avgDurationHours).toBe(8);
    expect(stats.currentStreak).toBe(2);
    expect(stats.onTimeEnoughPct).toBe(100);
  });
});
