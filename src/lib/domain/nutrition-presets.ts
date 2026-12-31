export interface DrinkPreset {
  name: string;
  caloriesPer100ml: number;
  sugarPer100ml: number;
  isHydrating: boolean;
}

export const DRINK_PRESETS: DrinkPreset[] = [
  { name: 'Nước lọc', caloriesPer100ml: 0, sugarPer100ml: 0, isHydrating: true },
  { name: 'Sữa tươi không đường', caloriesPer100ml: 61, sugarPer100ml: 4.8, isHydrating: true },
  { name: 'Sữa tươi có đường', caloriesPer100ml: 76, sugarPer100ml: 8.5, isHydrating: true },
  { name: 'Sữa đậu nành', caloriesPer100ml: 54, sugarPer100ml: 6.0, isHydrating: true },
  { name: 'Nước ngọt có ga', caloriesPer100ml: 42, sugarPer100ml: 10.6, isHydrating: false },
  { name: 'Pepsi / Coca không calo', caloriesPer100ml: 0, sugarPer100ml: 0, isHydrating: true },
  { name: 'Trà không đường', caloriesPer100ml: 1, sugarPer100ml: 0, isHydrating: true },
  { name: 'Cà phê đen không đường', caloriesPer100ml: 2, sugarPer100ml: 0, isHydrating: true },
  { name: 'Cà phê sữa', caloriesPer100ml: 78, sugarPer100ml: 10.2, isHydrating: false },
  { name: 'Nước điện giải', caloriesPer100ml: 24, sugarPer100ml: 5.8, isHydrating: true },
];

export const DRINK_VOLUMES_ML = [250, 350, 500, 750, 1000] as const;

export interface DrinkNutritionResult {
  calories_kcal: number;
  sugar_g: number;
  matchedPreset: boolean;
}

/**
 * Quy đổi năng lượng và đường cho một lần uống theo công thức:
 * V_chất = (M_uống / 100) * C_100ml
 */
export function calculateDrinkNutrition(
  drinkType: string,
  volumeMl: number
): DrinkNutritionResult {
  const normalized = drinkType.trim().toLowerCase();
  const preset = DRINK_PRESETS.find((item) => item.name.toLowerCase() === normalized);
  if (!preset) {
    return { calories_kcal: 0, sugar_g: 0, matchedPreset: false };
  }
  const factor = Math.max(0, volumeMl) / 100;
  return {
    calories_kcal: Math.round(preset.caloriesPer100ml * factor * 10) / 10,
    sugar_g: Math.round(preset.sugarPer100ml * factor * 10) / 10,
    matchedPreset: true,
  };
}

export interface DailyNutritionSummary {
  dateStr: string; // YYYY-MM-DD
  totalWaterMl: number;
  totalCaloriesKcal: number;
  mealCount: number;
  totalSugarG: number;
}

export interface NutritionGoals {
  dailyWaterGoalMl: number;
  dailyCalorieGoal: number;
  requireMealLogged?: boolean;
}

export interface StreakResult {
  currentStreak: number;
  bestStreak: number;
  todayCompleted: boolean;
  last30Days: Array<{ dateStr: string; metGoal: boolean; waterRatio: number }>;
}

function addDaysUtc(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function isDayNutritionGoalMet(
  summary: DailyNutritionSummary | undefined,
  goals: NutritionGoals
): boolean {
  if (!summary) return false;
  const metWater = summary.totalWaterMl >= goals.dailyWaterGoalMl;
  if (!metWater) return false;
  if (goals.requireMealLogged) {
    return summary.mealCount >= 1 && summary.totalCaloriesKcal <= goals.dailyCalorieGoal * 1.15;
  }
  return true;
}

/**
 * Tính chuỗi ngày liên tiếp đạt mục tiêu dinh dưỡng/nước uống và bản đồ nhiệt 30 ngày gần nhất.
 */
export function calculateNutritionStreak(
  summaries: DailyNutritionSummary[],
  goals: NutritionGoals,
  todayStr: string
): StreakResult {
  const byDate = new Map<string, DailyNutritionSummary>();
  for (const item of summaries) {
    byDate.set(item.dateStr, item);
  }

  const todayCompleted = isDayNutritionGoalMet(byDate.get(todayStr), goals);

  // Đếm chuỗi hiện tại: nếu hôm nay chưa xong thì kiểm tra từ hôm qua để không làm đứt chuỗi sớm
  let currentStreak = 0;
  let cursor = todayCompleted ? todayStr : addDaysUtc(todayStr, -1);
  while (isDayNutritionGoalMet(byDate.get(cursor), goals)) {
    currentStreak += 1;
    cursor = addDaysUtc(cursor, -1);
  }

  // Bản đồ nhiệt 30 ngày gần nhất (cũ -> mới)
  const last30Days: Array<{ dateStr: string; metGoal: boolean; waterRatio: number }> = [];
  for (let i = 29; i >= 0; i -= 1) {
    const dStr = addDaysUtc(todayStr, -i);
    const s = byDate.get(dStr);
    const ratio =
      goals.dailyWaterGoalMl > 0
        ? Math.min(1, (s?.totalWaterMl ?? 0) / goals.dailyWaterGoalMl)
        : 0;
    last30Days.push({
      dateStr: dStr,
      metGoal: isDayNutritionGoalMet(s, goals),
      waterRatio: ratio,
    });
  }

  // Tính chuỗi dài nhất trong lịch sử hiện có
  const allDates = Array.from(byDate.keys()).sort();
  let bestStreak = currentStreak;
  let running = 0;
  let prevDate: string | null = null;
  for (const d of allDates) {
    if (isDayNutritionGoalMet(byDate.get(d), goals)) {
      if (prevDate && addDaysUtc(prevDate, 1) === d) {
        running += 1;
      } else {
        running = 1;
      }
      bestStreak = Math.max(bestStreak, running);
      prevDate = d;
    } else {
      running = 0;
      prevDate = null;
    }
  }

  return { currentStreak, bestStreak, todayCompleted, last30Days };
}
