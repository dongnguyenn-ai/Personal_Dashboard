'use client';

import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Flame,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { WaterModal } from '@/components/calendar/WaterModal';
import { EventModal } from '@/components/calendar/EventModal';
import { LiquidAddButton } from '@/components/ui/LiquidAddButton';
import {
  calculateNutritionStreak,
  type DailyNutritionSummary,
} from '@/lib/domain/nutrition-presets';
import { cn, formatCurrencyVND, formatLocalDateStr, formatTimeHHMM } from '@/lib/utils';

const GITHUB_LEVELS = [
  'bg-[#ebedf0] dark:bg-[#1f2937]',
  'bg-[#9be9a8] dark:bg-[#0e4429]',
  'bg-[#40c463] dark:bg-[#006d32]',
  'bg-[#30a14e] dark:bg-[#26a641]',
  'bg-[#216e39] dark:bg-[#39d353]',
];

function getWaterLevel(ratio: number): 0 | 1 | 2 | 3 | 4 {
  if (ratio <= 0) return 0;
  if (ratio < 0.35) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1) return 3;
  return 4;
}

export default function NutritionPage() {
  const { profile, events, waterLogs, deleteWaterLog } = useAppData();
  const todayStr = formatLocalDateStr();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);
  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [mealModalOpen, setMealModalOpen] = useState(false);

  const dailySummaries = useMemo<DailyNutritionSummary[]>(() => {
    const map = new Map<string, DailyNutritionSummary>();
    const ensure = (dStr: string) => {
      if (!map.has(dStr)) {
        map.set(dStr, {
          dateStr: dStr,
          totalWaterMl: 0,
          totalCaloriesKcal: 0,
          mealCount: 0,
          totalSugarG: 0,
        });
      }
      return map.get(dStr)!;
    };

    for (const w of waterLogs) {
      const s = ensure(w.log_date);
      s.totalWaterMl += w.volume_ml;
      s.totalCaloriesKcal += w.calories_kcal;
      s.totalSugarG += w.sugar_g;
    }

    for (const ev of events) {
      if (ev.event_type === 'meal' && ev.meal) {
        const dStr = formatLocalDateStr(new Date(ev.start_at));
        const s = ensure(dStr);
        s.mealCount += 1;
        s.totalCaloriesKcal += ev.meal.calories_kcal;
        s.totalSugarG += ev.meal.sugar_g;
      }
    }

    return Array.from(map.values());
  }, [events, waterLogs]);

  const streak = useMemo(
    () =>
      calculateNutritionStreak(
        dailySummaries,
        {
          dailyWaterGoalMl: profile.daily_water_goal_ml,
          dailyCalorieGoal: profile.daily_calorie_goal,
          requireMealLogged: false,
        },
        todayStr
      ),
    [dailySummaries, profile.daily_water_goal_ml, profile.daily_calorie_goal, todayStr]
  );

  // Xếp 30 ngày gần nhất theo lưới cột tuần (kiểu GitHub contribution)
  const githubColumns = useMemo(() => {
    const cells = streak.last30Days;
    if (cells.length === 0) return [];
    const firstDate = new Date(`${cells[0].dateStr}T00:00:00`);
    const leadingBlanks = (firstDate.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const padded: Array<(typeof cells)[number] | null> = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...cells,
    ];
    const cols: Array<Array<(typeof cells)[number] | null>> = [];
    for (let i = 0; i < padded.length; i += 7) {
      cols.push(padded.slice(i, i + 7));
    }
    return cols;
  }, [streak.last30Days]);

  const dayMeals = useMemo(
    () =>
      events
        .filter(
          (ev) => ev.event_type === 'meal' && formatLocalDateStr(new Date(ev.start_at)) === selectedDate
        )
        .sort((a, b) => a.start_at.localeCompare(b.start_at)),
    [events, selectedDate]
  );

  const dayWater = useMemo(
    () => waterLogs.filter((w) => w.log_date === selectedDate),
    [waterLogs, selectedDate]
  );

  const totals = useMemo(() => {
    const waterMl = dayWater.reduce((s, w) => s + w.volume_ml, 0);
    const mealCal = dayMeals.reduce((s, e) => s + (e.meal?.calories_kcal ?? 0), 0);
    const drinkCal = dayWater.reduce((s, w) => s + w.calories_kcal, 0);
    const carbs = dayMeals.reduce((s, e) => s + (e.meal?.carbs_g ?? 0), 0);
    const protein = dayMeals.reduce((s, e) => s + (e.meal?.protein_g ?? 0), 0);
    const fat = dayMeals.reduce((s, e) => s + (e.meal?.fat_g ?? 0), 0);
    const sugar =
      dayMeals.reduce((s, e) => s + (e.meal?.sugar_g ?? 0), 0) +
      dayWater.reduce((s, w) => s + w.sugar_g, 0);
    return {
      waterMl,
      calories: Math.round(mealCal + drinkCal),
      carbs: Math.round(carbs * 10) / 10,
      protein: Math.round(protein * 10) / 10,
      fat: Math.round(fat * 10) / 10,
      sugar: Math.round(sugar * 10) / 10,
    };
  }, [dayMeals, dayWater]);

  const waterPct = Math.min(100, Math.round((totals.waterMl / profile.daily_water_goal_ml) * 100));
  const calPct = Math.min(100, Math.round((totals.calories / profile.daily_calorie_goal) * 100));

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Bữa ăn & Nước</h1>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          />
          <button
            type="button"
            onClick={() => setWaterModalOpen(true)}
            title="Ghi nước"
            aria-label="Ghi nước"
            className="liquid-pill inline-flex h-11 w-11 items-center justify-center rounded-2xl border bg-[var(--surface)] text-sky-500 hover:bg-sky-500/10"
          >
            <Droplets className="h-5 w-5" />
          </button>
          <LiquidAddButton onClick={() => setMealModalOpen(true)} ariaLabel="Thêm bữa ăn" />
        </div>
      </div>

      {/* Chuỗi ngày duy trì (Streak) & Bản đồ nhiệt 30 ngày kiểu GitHub contribution */}
      <section className="animate-fade-up grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="flex flex-col justify-between rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Flame className="h-4 w-4 text-orange-500" /> Chuỗi đạt mục tiêu nước
          </div>
          <div className="my-2 flex items-baseline gap-2">
            <span className="text-4xl font-bold text-orange-600 dark:text-orange-400">
              {streak.currentStreak}
            </span>
            <span className="text-sm text-[var(--text-muted)]">ngày</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Kỷ lục: <strong>{streak.bestStreak} ngày</strong>
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold">Bản đồ nhiệt 30 ngày gần nhất</span>
            <span className="text-[var(--text-muted)]">
              {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml/ngày
            </span>
          </div>

          <div className="flex items-start gap-2 overflow-x-auto pb-1">
            <div className="flex shrink-0 flex-col gap-1.5 text-[10px] text-[var(--text-muted)]">
              {['T2', '', 'T4', '', 'T6', '', ''].map((lbl, idx) => (
                <div key={idx} className="flex h-5 items-center justify-end pr-0.5">
                  {lbl}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5">
              {githubColumns.map((col, colIdx) => (
                <div key={colIdx} className="flex flex-col gap-1.5">
                  {col.map((cell, rowIdx) => {
                    if (!cell) {
                      return <div key={`b-${colIdx}-${rowIdx}`} className="h-5 w-5" />;
                    }
                    const level = getWaterLevel(cell.waterRatio);
                    const pct = Math.round(cell.waterRatio * 100);
                    const tooltip = `${cell.dateStr}: ${pct}% mục tiêu`;
                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr)}
                        onMouseEnter={() => setHoveredCell(tooltip)}
                        onMouseLeave={() => setHoveredCell(null)}
                        title={tooltip}
                        aria-label={tooltip}
                        className={cn(
                          'h-5 w-5 rounded-[4px] border border-black/5 transition-transform hover:scale-115 dark:border-white/10',
                          GITHUB_LEVELS[level],
                          selectedDate === cell.dateStr && 'ring-2 ring-[var(--accent)] ring-offset-1'
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
            <div className="min-h-[16px]">
              {hoveredCell && <span className="font-medium text-[var(--text)]">{hoveredCell}</span>}
            </div>
            <div className="flex items-center gap-1">
              <span>Ít</span>
              {GITHUB_LEVELS.map((cls, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'inline-block h-3 w-3 rounded-[2px] border border-black/10 dark:border-white/10',
                    cls
                  )}
                />
              ))}
              <span>Nhiều</span>
            </div>
          </div>
        </div>
      </section>

      {/* Thanh tiến độ dinh dưỡng trong ngày */}
      <section className="animate-fade-up grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">Lượng nước</span>
            <span className="font-semibold">{waterPct}%</span>
          </div>
          <div className="mt-1 text-lg font-semibold">
            {totals.waterMl.toLocaleString('vi-VN')} /{' '}
            {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${waterPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">Năng lượng</span>
            <span className="font-semibold">{calPct}%</span>
          </div>
          <div className="mt-1 text-lg font-semibold">
            {totals.calories.toLocaleString('vi-VN')} /{' '}
            {profile.daily_calorie_goal.toLocaleString('vi-VN')} kcal
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${calPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Tinh bột / Đạm / Béo</div>
          <div className="mt-1 text-sm font-semibold">
            {totals.carbs}g · {totals.protein}g · {totals.fat}g
          </div>
          <div className="mt-2 text-[11px] text-[var(--text-muted)]">
            {dayMeals.length} bữa ăn
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Lượng đường</div>
          <div
            className={cn(
              'mt-1 text-lg font-semibold',
              totals.sugar > profile.daily_sugar_limit_g && 'text-rose-600'
            )}
          >
            {totals.sugar} / {profile.daily_sugar_limit_g} g
          </div>
        </div>
      </section>

      {/* Chi tiết bữa ăn & đồ uống trong ngày */}
      <div className="animate-fade-up grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Utensils className="h-4 w-4 text-amber-600" /> Bữa ăn ngày {selectedDate}
          </h2>
          {dayMeals.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Chưa có bữa ăn nào.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dayMeals.map((ev) => (
                <div key={ev.id} className="flex gap-3 rounded-xl border p-3 text-xs">
                  {ev.meal?.image_data_url && (
                    <img
                      src={ev.meal.image_data_url}
                      alt={ev.title}
                      className="h-16 w-16 shrink-0 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{ev.title}</span>
                      <span className="shrink-0 font-semibold text-amber-700 dark:text-amber-300">
                        {ev.meal?.calories_kcal ?? 0} kcal
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {formatTimeHHMM(ev.start_at)}
                      {ev.cost_amount > 0 && ` · ${formatCurrencyVND(ev.cost_amount)}`}
                      {ev.meal?.ai_estimated && ' · AI'}
                    </div>
                    {ev.meal && (
                      <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>Tinh bột: {ev.meal.carbs_g}g</span>
                        <span>Đạm: {ev.meal.protein_g}g</span>
                        <span>Béo: {ev.meal.fat_g}g</span>
                        <span>Đường: {ev.meal.sugar_g}g</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Droplets className="h-4 w-4 text-sky-500" /> Đồ uống ngày {selectedDate}
          </h2>
          {dayWater.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Chưa có đồ uống nào.
            </p>
          ) : (
            <div className="divide-y">
              {dayWater.map((w) => (
                <div key={w.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-medium">
                      {w.drink_type} · {w.volume_ml} ml
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {w.calories_kcal} kcal · {w.sugar_g}g đường
                      {w.cost_amount > 0 && ` · ${formatCurrencyVND(w.cost_amount)}`}
                      {w.is_ai_estimated && ' · AI'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteWaterLog(w.id)}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                    aria-label="Xóa"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <WaterModal
        open={waterModalOpen}
        onClose={() => setWaterModalOpen(false)}
        defaultDate={selectedDate}
      />
      <EventModal
        open={mealModalOpen}
        onClose={() => setMealModalOpen(false)}
        initialType="meal"
      />
    </div>
  );
}
