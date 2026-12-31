'use client';

import React, { useMemo, useState } from 'react';
import {
  Droplets,
  Flame,
  Moon,
  Plus,
  Trash2,
  Utensils,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { WaterModal } from '@/components/calendar/WaterModal';
import { EventModal } from '@/components/calendar/EventModal';
import {
  calculateNutritionStreak,
  type DailyNutritionSummary,
} from '@/lib/domain/nutrition-presets';
import { SLEEP_QUALITY_META, getSleepDurationHours } from '@/lib/domain/sleep-classifier';
import { cn, formatCurrencyVND, formatLocalDateStr, formatTimeHHMM } from '@/lib/utils';

export default function NutritionPage() {
  const { profile, events, waterLogs, deleteWaterLog } = useAppData();
  const todayStr = formatLocalDateStr();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [mealModalOpen, setMealModalOpen] = useState(false);

  // Tổng hợp dữ liệu theo ngày để tính chuỗi ngày (streak)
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

  const recentSleeps = useMemo(
    () =>
      events
        .filter((e) => e.event_type === 'sleep' && e.sleep)
        .sort((a, b) => b.end_at.localeCompare(a.end_at))
        .slice(0, 5),
    [events]
  );

  const waterPct = Math.min(100, Math.round((totals.waterMl / profile.daily_water_goal_ml) * 100));
  const calPct = Math.min(100, Math.round((totals.calories / profile.daily_calorie_goal) * 100));

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Bữa ăn, Nước uống & Sức khỏe</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Theo dõi năng lượng, chất dinh dưỡng, nước uống theo ngày và chuỗi ngày duy trì tiến độ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          />
          <button
            type="button"
            onClick={() => setWaterModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Droplets className="h-3.5 w-3.5 text-sky-500" /> Ghi nước
          </button>
          <button
            type="button"
            onClick={() => setMealModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm bữa ăn
          </button>
        </div>
      </div>

      {/* Chuỗi ngày duy trì (Streak) & Bản đồ nhiệt 30 ngày */}
      <section className="mb-5 grid gap-4 lg:grid-cols-[260px_1fr]">
        <div className="flex flex-col justify-between rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Flame className="h-4 w-4 text-orange-500" /> Chuỗi ngày đạt mục tiêu nước
          </div>
          <div className="my-2 flex items-baseline gap-2">
            <span className="text-4xl font-bold text-orange-600 dark:text-orange-400">
              {streak.currentStreak}
            </span>
            <span className="text-sm text-[var(--text-muted)]">ngày liên tiếp</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Kỷ lục cao nhất: <strong>{streak.bestStreak} ngày</strong>
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between text-xs">
            <span className="font-semibold">Bản đồ nhiệt 30 ngày gần nhất</span>
            <span className="text-[var(--text-muted)]">
              Mục tiêu: {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml/ngày
            </span>
          </div>
          <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-15">
            {streak.last30Days.map((cell) => (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDate(cell.dateStr)}
                title={`${cell.dateStr}: ${Math.round(cell.waterRatio * 100)}% mục tiêu`}
                className={cn(
                  'aspect-square rounded-md border transition hover:scale-105',
                  cell.metGoal
                    ? 'border-emerald-600 bg-emerald-500'
                    : cell.waterRatio >= 0.5
                      ? 'border-sky-300 bg-sky-200 dark:border-sky-800 dark:bg-sky-900'
                      : cell.waterRatio > 0
                        ? 'border-sky-200 bg-sky-100 dark:border-sky-900 dark:bg-sky-950'
                        : 'bg-[var(--surface-muted)]',
                  selectedDate === cell.dateStr && 'ring-2 ring-[var(--accent)]'
                )}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Thanh tiến độ dinh dưỡng trong ngày */}
      <section className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${waterPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">Năng lượng nạp vào</span>
            <span className="font-semibold">{calPct}%</span>
          </div>
          <div className="mt-1 text-lg font-semibold">
            {totals.calories.toLocaleString('vi-VN')} /{' '}
            {profile.daily_calorie_goal.toLocaleString('vi-VN')} kcal
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${calPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Tinh bột / Đạm / Béo</div>
          <div className="mt-1 text-sm font-semibold">
            {totals.carbs}g · {totals.protein}g · {totals.fat}g
          </div>
          <div className="mt-2 text-[11px] text-[var(--text-muted)]">
            Tổng từ {dayMeals.length} bữa ăn đã ghi
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Tổng lượng đường</div>
          <div
            className={cn(
              'mt-1 text-lg font-semibold',
              totals.sugar > profile.daily_sugar_limit_g && 'text-rose-600'
            )}
          >
            {totals.sugar} / {profile.daily_sugar_limit_g} g
          </div>
          <div className="mt-2 text-[11px] text-[var(--text-muted)]">
            Bao gồm cả đồ uống có đường
          </div>
        </div>
      </section>

      {/* Chi tiết bữa ăn & đồ uống trong ngày */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Utensils className="h-4 w-4 text-amber-600" /> Bữa ăn ngày {selectedDate}
          </h2>
          {dayMeals.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Chưa có bữa ăn nào trong ngày này.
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
                      {ev.meal?.ai_estimated && ' · Ước tính bởi AI'}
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

        <div className="space-y-4">
          <section className="rounded-2xl border bg-[var(--surface)] p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Droplets className="h-4 w-4 text-sky-500" /> Đồ uống ngày {selectedDate}
            </h2>
            {dayWater.length === 0 ? (
              <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có đồ uống nào được ghi trong ngày này.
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
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border bg-[var(--surface)] p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Moon className="h-4 w-4 text-slate-500" /> Chất lượng giấc ngủ gần đây
            </h2>
            {recentSleeps.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Chưa có dữ liệu giấc ngủ.</p>
            ) : (
              <div className="space-y-2">
                {recentSleeps.map((ev) => {
                  const meta = SLEEP_QUALITY_META[ev.sleep!.quality_label];
                  return (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium">
                          {ev.sleep!.wake_date} · {getSleepDurationHours(ev.start_at, ev.end_at)} giờ
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {formatTimeHHMM(ev.start_at)} → {formatTimeHHMM(ev.end_at)}
                        </div>
                      </div>
                      <span className={cn('rounded-full border px-2 py-0.5 text-[10px]', meta.badgeClass)}>
                        {meta.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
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
