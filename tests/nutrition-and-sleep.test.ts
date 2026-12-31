import { describe, expect, it } from 'vitest';
import {
  calculateDrinkNutrition,
  calculateNutritionStreak,
} from '@/lib/domain/nutrition-presets';
import { classifySleepQuality, computeWakeDate } from '@/lib/domain/sleep-classifier';

describe('Dinh dưỡng đồ uống & Chuỗi ngày (Streak)', () => {
  it('quy đổi chính xác năng lượng và đường theo bảng định mức 100ml', () => {
    expect(calculateDrinkNutrition('Nước lọc', 500)).toEqual({
      calories_kcal: 0,
      sugar_g: 0,
      matchedPreset: true,
    });
    expect(calculateDrinkNutrition('Sữa đậu nành', 250)).toEqual({
      calories_kcal: 135,
      sugar_g: 15,
      matchedPreset: true,
    });
    expect(calculateDrinkNutrition('Trà sữa trân châu nhà làm', 500).matchedPreset).toBe(false);
  });

  it('tính đúng chuỗi ngày liên tiếp và không đứt chuỗi sớm khi hôm nay chưa xong', () => {
    const result = calculateNutritionStreak(
      [
        { dateStr: '2026-12-27', totalWaterMl: 2000, totalCaloriesKcal: 1800, mealCount: 2, totalSugarG: 20 },
        { dateStr: '2026-12-28', totalWaterMl: 2200, totalCaloriesKcal: 1900, mealCount: 2, totalSugarG: 25 },
        { dateStr: '2026-12-29', totalWaterMl: 2100, totalCaloriesKcal: 2000, mealCount: 2, totalSugarG: 22 },
        { dateStr: '2026-12-30', totalWaterMl: 1000, totalCaloriesKcal: 600, mealCount: 1, totalSugarG: 5 },
      ],
      { dailyWaterGoalMl: 2000, dailyCalorieGoal: 2100 },
      '2026-12-30'
    );
    expect(result.todayCompleted).toBe(false);
    expect(result.currentStreak).toBe(3);
    expect(result.bestStreak).toBe(3);
    expect(result.last30Days).toHaveLength(30);
  });
});

describe('Phân loại 4 trạng thái giấc ngủ vắt qua nửa đêm', () => {
  it('gán đúng ngày thức dậy cho giấc ngủ xuyên đêm', () => {
    const end = new Date(2026, 11, 30, 7, 15).toISOString();
    expect(computeWakeDate(end)).toBe('2026-12-30');
  });

  it('nhận diện đủ cả 4 trạng thái giấc ngủ', () => {
    const makeIso = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
    expect(classifySleepQuality(makeIso(29, 23, 20), makeIso(30, 7, 0), '23:30', 7.5)).toBe('on_time_enough');
    expect(classifySleepQuality(makeIso(30, 0, 30), makeIso(30, 8, 30), '23:30', 7.5)).toBe('late_enough');
    expect(classifySleepQuality(makeIso(29, 23, 0), makeIso(30, 5, 0), '23:30', 7.5)).toBe('on_time_short');
    expect(classifySleepQuality(makeIso(30, 1, 30), makeIso(30, 6, 30), '23:30', 7.5)).toBe('late_short');
  });
});
