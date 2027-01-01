'use client';

import React, { useMemo, useState } from 'react';
import { addDays } from 'date-fns';
import {
  Beef,
  Candy,
  Droplets,
  Flame,
  Trash2,
  Utensils,
  Wheat,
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

function formatDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'ngày hôm nay';
  const yesterdayStr = formatLocalDateStr(addDays(new Date(), -1));
  if (dateStr === yesterdayStr) return 'ngày hôm qua';
  return `ngày ${dateStr.slice(8, 10)}/${dateStr.slice(5, 7)}/${dateStr.slice(0, 4)}`;
}

/**
 * Biểu tượng ly nước SVG có mực nước dâng lên theo phần trăm hoàn thành trong ngày.
 */
function WaterGlassGraphic({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const topY = 12;
  const bottomY = 66;
  const fillHeight = ((bottomY - topY) * clamped) / 100;
  const waterY = bottomY - fillHeight;
  return (
    <svg viewBox="0 0 64 76" className="h-20 w-16 shrink-0" aria-hidden="true">
      <defs>
        <clipPath id="waterGlassClip">
          <path d="M12 10 L52 10 L46 66 Q45.5 70 41 70 L23 70 Q18.5 70 18 66 Z" />
        </clipPath>
        <linearGradient id="waterFillGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
      </defs>
      {/* Nền ly */}
      <path
        d="M12 10 L52 10 L46 66 Q45.5 70 41 70 L23 70 Q18.5 70 18 66 Z"
        fill="currentColor"
        className="text-sky-500/10"
      />
      {/* Mực nước bên trong */}
      <g clipPath="url(#waterGlassClip)">
        <rect
          x="8"
          y={waterY}
          width="48"
          height={fillHeight + 8}
          fill="url(#waterFillGrad)"
          className="transition-all duration-700 ease-out"
        />
        {clamped > 0 && (
          <path
            d={`M8 ${waterY} Q20 ${waterY - 3} 32 ${waterY} T56 ${waterY}`}
            stroke="#bae6fd"
            strokeWidth="2"
            fill="none"
            className="transition-all duration-700 ease-out"
          />
        )}
      </g>
      {/* Viền ly thủy tinh */}
      <path
        d="M12 10 L52 10 L46 66 Q45.5 70 41 70 L23 70 Q18.5 70 18 66 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        className="text-sky-500/60"
      />
      {/* Vệt sáng phản quang trên ly */}
      <path
        d="M19 18 L22 58"
        stroke="white"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

/**
 * Biểu tượng vòng cung năng lượng (calo) cách điệu.
 */
function CalorieArcGraphic({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  return (
    <div className="relative flex h-18 w-18 shrink-0 items-center justify-center">
      <svg viewBox="0 0 72 72" className="h-18 w-18 -rotate-90">
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="7"
          className="stroke-amber-500/15"
        />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className={cn(
            'transition-all duration-700 ease-out',
            percent > 100 ? 'stroke-rose-500' : 'stroke-amber-500'
          )}
        />
      </svg>
      <Flame
        className={cn(
          'absolute h-6 w-6',
          percent > 100 ? 'text-rose-500' : 'text-amber-500'
        )}
      />
    </div>
  );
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

  const githubColumns = useMemo(() => {
    const cells = streak.last30Days;
    if (cells.length === 0) return [];
    const firstDate = new Date(`${cells[0].dateStr}T00:00:00`);
    const leadingBlanks = (firstDate.getDay() + 6) % 7;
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
  const calPct = Math.round((totals.calories / profile.daily_calorie_goal) * 100);
  const sugarPct = Math.min(
    100,
    Math.round((totals.sugar / Math.max(1, profile.daily_sugar_limit_g)) * 100)
  );
  const macroTotal = Math.max(1, totals.carbs + totals.protein + totals.fat);
  const dayLabel = formatDayLabel(selectedDate, todayStr);

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-5 sm:px-6">
      {/* Đầu trang + ô streak thu gọn */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight">Bữa ăn &amp; Nước</h1>
          {/* Ô nhỏ hiển thị biểu tượng streak và số */}
          <div
            title={`Kỷ lục: ${streak.bestStreak} ngày`}
            className="inline-flex items-center gap-1 rounded-full border border-orange-300/60 bg-orange-500/10 px-2.5 py-1 text-orange-600 dark:text-orange-400"
          >
            <Flame className="h-4 w-4 fill-current" />
            <span className="text-sm font-bold tabular-nums">{streak.currentStreak}</span>
          </div>
        </div>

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

      {/* Hàng 1: Ly nước + Năng lượng + Lượng đường + Bản đồ nhiệt 30 ngày thu gọn */}
      <section className="animate-fade-up grid gap-3 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_0.9fr_auto]">
        {/* Lượng nước với hình ly nước SVG dâng mực nước */}
        <div className="flex items-center gap-4 rounded-3xl border bg-[var(--surface)] p-4">
          <WaterGlassGraphic percent={waterPct} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-[var(--text-muted)]">Lượng nước</div>
            <div className="mt-0.5 text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {waterPct}%
            </div>
            <div className="text-xs tabular-nums text-[var(--text-muted)]">
              {totals.waterMl.toLocaleString('vi-VN')} /{' '}
              {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml
            </div>
          </div>
        </div>

        {/* Năng lượng với vòng cung lửa */}
        <div className="flex items-center gap-3.5 rounded-3xl border bg-[var(--surface)] p-4">
          <CalorieArcGraphic percent={calPct} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium text-[var(--text-muted)]">Năng lượng</div>
            <div className="mt-0.5 text-2xl font-bold tabular-nums">
              {totals.calories.toLocaleString('vi-VN')}
              <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">kcal</span>
            </div>
            <div className="text-xs tabular-nums text-[var(--text-muted)]">
              / {profile.daily_calorie_goal.toLocaleString('vi-VN')} ({calPct}%)
            </div>
          </div>
        </div>

        {/* Lượng đường với thước mức */}
        <div className="flex flex-col justify-between rounded-3xl border bg-[var(--surface)] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">Lượng đường</span>
            <Candy
              className={cn(
                'h-4 w-4',
                totals.sugar > profile.daily_sugar_limit_g ? 'text-rose-500' : 'text-emerald-500'
              )}
            />
          </div>
          <div
            className={cn(
              'my-1 text-2xl font-bold tabular-nums',
              totals.sugar > profile.daily_sugar_limit_g && 'text-rose-600 dark:text-rose-400'
            )}
          >
            {totals.sugar}
            <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
              / {profile.daily_sugar_limit_g} g
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-700',
                totals.sugar > profile.daily_sugar_limit_g ? 'bg-rose-500' : 'bg-emerald-500'
              )}
              style={{ width: `${sugarPct}%` }}
            />
          </div>
        </div>

        {/* Bản đồ nhiệt 30 ngày thu gọn kiểu GitHub */}
        <div className="flex flex-col justify-between rounded-3xl border bg-[var(--surface)] p-3.5">
          <div className="mb-2 flex items-center justify-between gap-3 text-[11px]">
            <span className="font-semibold">30 ngày</span>
            <div className="flex items-center gap-0.5">
              {GITHUB_LEVELS.map((cls, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'inline-block h-2 w-2 rounded-[2px] border border-black/10 dark:border-white/10',
                    cls
                  )}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-1">
            {githubColumns.map((col, colIdx) => (
              <div key={colIdx} className="flex flex-col gap-1">
                {col.map((cell, rowIdx) => {
                  if (!cell) {
                    return <div key={`b-${colIdx}-${rowIdx}`} className="h-3.5 w-3.5" />;
                  }
                  const level = getWaterLevel(cell.waterRatio);
                  const tooltip = `${cell.dateStr}: ${Math.round(cell.waterRatio * 100)}%`;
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
                        'h-3.5 w-3.5 rounded-[3px] border border-black/5 transition-transform hover:scale-125 dark:border-white/10',
                        GITHUB_LEVELS[level],
                        selectedDate === cell.dateStr && 'ring-1 ring-[var(--accent)] ring-offset-1'
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>

          <div className="mt-1.5 min-h-[14px] text-[10px] text-[var(--text-muted)]">
            {hoveredCell}
          </div>
        </div>
      </section>

      {/* Hàng 2: 3 ô riêng biệt cho Tinh bột, Đạm, Béo */}
      <section className="animate-fade-up grid grid-cols-3 gap-3">
        {[
          {
            label: 'Tinh bột',
            value: totals.carbs,
            color: 'bg-amber-500',
            text: 'text-amber-600 dark:text-amber-400',
            iconBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
            Icon: Wheat,
          },
          {
            label: 'Đạm',
            value: totals.protein,
            color: 'bg-rose-500',
            text: 'text-rose-600 dark:text-rose-400',
            iconBg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
            Icon: Beef,
          },
          {
            label: 'Chất béo',
            value: totals.fat,
            color: 'bg-violet-500',
            text: 'text-violet-600 dark:text-violet-400',
            iconBg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
            Icon: Droplets,
          },
        ].map(({ label, value, color, text, iconBg, Icon }) => {
          const share = Math.round((value / macroTotal) * 100);
          return (
            <div key={label} className="rounded-3xl border bg-[var(--surface)] p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--text-muted)] sm:text-xs">
                  {label}
                </span>
                <span className={cn('flex h-7 w-7 items-center justify-center rounded-xl', iconBg)}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className={cn('mt-1.5 text-xl font-bold tabular-nums sm:text-2xl', text)}>
                {value}
                <span className="ml-0.5 text-xs font-normal text-[var(--text-muted)]">g</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className={cn('h-full rounded-full transition-all duration-700', color)}
                  style={{ width: `${value > 0 ? Math.max(6, share) : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Hàng 3: Bữa ăn & Lượng nước ngày hôm nay */}
      <div className="animate-fade-up grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Utensils className="h-4 w-4 text-amber-600" /> Bữa ăn {dayLabel}
          </h2>
          {dayMeals.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Chưa có bữa ăn nào.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dayMeals.map((ev) => (
                <div key={ev.id} className="flex gap-3 rounded-2xl border p-3 text-xs">
                  {ev.meal?.image_data_url && (
                    <img
                      src={ev.meal.image_data_url}
                      alt={ev.title}
                      className="h-16 w-16 shrink-0 rounded-xl object-cover"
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

        <section className="rounded-3xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <Droplets className="h-4 w-4 text-sky-500" /> Lượng nước {dayLabel}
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
