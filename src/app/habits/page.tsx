'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { YearHeatmap } from '@/components/ui/YearHeatmap';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  computeMonthlyCompletionTrend,
  computeWeeklyHabitPercentages,
  computeYearlyHabitHeatmap,
  formatHabitFrequency,
  isHabitCompletedOnDate,
} from '@/lib/domain/habit-analytics';
import { GOOGLE_EVENT_COLORS, IconPicker, renderAppIcon } from '@/lib/icons';
import type { Habit, HabitLinkedSource } from '@/types/database';
import { cn, formatLocalDateStr } from '@/lib/utils';

const GITHUB_HEAT_LEVELS = [
  'bg-[#ebedf0] dark:bg-[#1f2937]',
  'bg-[#9be9a8] dark:bg-[#0e4429]',
  'bg-[#40c463] dark:bg-[#006d32]',
  'bg-[#30a14e] dark:bg-[#26a641]',
  'bg-[#216e39] dark:bg-[#39d353]',
];

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const LINKED_SOURCE_LABELS: Record<NonNullable<HabitLinkedSource>, string> = {
  water_goal: 'Đạt mục tiêu nước uống trên Lịch',
  meditation: 'Có sự kiện Tập thiền trên Lịch',
  sleep_early: 'Đi ngủ đúng giờ trên Lịch',
};

export default function HabitsPage() {
  const {
    habits,
    habitLogs,
    events,
    waterLogs,
    profile,
    saveHabit,
    deleteHabit,
    toggleHabitLog,
    pushToast,
  } = useAppData();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const today = new Date();
  const todayStr = formatLocalDateStr(today);
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [heatmapHabitId, setHeatmapHabitId] = useState<string>('');
  const [weekAnchor, setWeekAnchor] = useState<Date>(() =>
    startOfWeek(new Date(), { weekStartsOn: 1 })
  );
  const [selectedMonth, setSelectedMonth] = useState(
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  );
  const [justTickedKey, setJustTickedKey] = useState<string | null>(null);

  // Modal tạo / sửa thói quen
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>('flame');
  const [color, setColor] = useState<string>('#33B679');
  const [weeklyTarget, setWeeklyTarget] = useState<number>(7);
  const [linkedSource, setLinkedSource] = useState<HabitLinkedSource>(null);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekAnchor, i)),
    [weekAnchor]
  );
  const weekDateStrs = useMemo(
    () => weekDates.map((d) => formatLocalDateStr(d)),
    [weekDates]
  );

  const heatmapData = useMemo(
    () =>
      computeYearlyHabitHeatmap(
        habits,
        selectedYear,
        habitLogs,
        events,
        waterLogs,
        profile,
        heatmapHabitId || null
      ),
    [habits, selectedYear, habitLogs, events, waterLogs, profile, heatmapHabitId]
  );

  const weeklyStats = useMemo(
    () =>
      computeWeeklyHabitPercentages(
        habits,
        weekDateStrs,
        habitLogs,
        events,
        waterLogs,
        profile
      ),
    [habits, weekDateStrs, habitLogs, events, waterLogs, profile]
  );

  const monthlyTrend = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    return computeMonthlyCompletionTrend(
      habits,
      y,
      (m || 1) - 1,
      habitLogs,
      events,
      waterLogs,
      profile
    );
  }, [habits, selectedMonth, habitLogs, events, waterLogs, profile]);

  const openCreateModal = () => {
    setEditingHabit(null);
    setName('');
    setIcon('flame');
    setColor('#33B679');
    setWeeklyTarget(7);
    setLinkedSource(null);
    setModalOpen(true);
  };

  const openEditModal = (habit: Habit) => {
    setEditingHabit(habit);
    setName(habit.name);
    setIcon(habit.icon || 'flame');
    setColor(habit.color || '#33B679');
    setWeeklyTarget(habit.weekly_target);
    setLinkedSource(habit.linked_source ?? null);
    setModalOpen(true);
  };

  const handleSaveHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      pushToast('Hãy nhập tên thói quen.', 'error');
      return;
    }
    saveHabit({
      id: editingHabit?.id,
      name: name.trim(),
      icon: icon || 'flame',
      color,
      weekly_target: weeklyTarget,
      linked_source: linkedSource,
    });
    pushToast(editingHabit ? 'Đã cập nhật thói quen.' : 'Đã thêm thói quen mới.', 'success');
    setModalOpen(false);
  };

  const handleToggleDay = (habit: Habit, dateStr: string, currentCompleted: boolean) => {
    const next = !currentCompleted;
    toggleHabitLog(habit.id, dateStr, next);
    if (next) {
      const key = `${habit.id}:${dateStr}`;
      setJustTickedKey(key);
      window.setTimeout(() => {
        setJustTickedKey((prev) => (prev === key ? null : prev));
      }, 300);
    }
  };

  const barChartHeight = Math.max(220, habits.length * 42 + 40);

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
      {/* Đầu trang */}
      <div className="animate-fade-up flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Flame className="h-5 w-5 text-emerald-500" />
            Theo dõi thói quen (Habit Tracker)
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Kết hợp tự theo dõi hằng tuần & đồng bộ sẵn Uống đủ nước, Tập thiền, Ngủ sớm từ Lịch trung tâm
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          >
            {[today.getFullYear() - 1, today.getFullYear(), today.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Thêm thói quen
          </button>
        </div>
      </div>

      {/* Bản đồ nhiệt lớn 1 năm phía trên (kiểu GitHub Contribution) */}
      <section className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">
              Bản đồ nhiệt thực hiện trong năm {selectedYear}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Màu càng đậm biểu thị tỷ lệ hoàn thành các thói quen trong ngày càng cao
            </p>
          </div>
          <select
            value={heatmapHabitId}
            onChange={(e) => setHeatmapHabitId(e.target.value)}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs outline-none"
          >
            <option value="">Tất cả thói quen ({habits.length})</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>

        <YearHeatmap
          year={selectedYear}
          getCellStyle={(dateStr) => {
            const cell = heatmapData.get(dateStr);
            if (!cell || cell.total === 0) {
              return {
                colorClass: GITHUB_HEAT_LEVELS[0],
                tooltip: `${dateStr}: Chưa có thói quen`,
              };
            }
            return {
              colorClass: GITHUB_HEAT_LEVELS[cell.level],
              tooltip: `${dateStr}: ${cell.count}/${cell.total} thói quen (${cell.percent}%)`,
            };
          }}
          legendLeftLabel="Ít"
          legendRightLabel="Nhiều"
          legendItems={GITHUB_HEAT_LEVELS.map((cls) => ({
            label: '',
            colorClass: cls,
          }))}
        />
      </section>

      {/* Hai biểu đồ: cột ngang phần trăm theo tuần & đường kẻ phần trăm theo tháng */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Hoàn thành theo tuần (%)</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Tuần {format(weekDates[0], 'dd/MM')} – {format(weekDates[6], 'dd/MM')}
              </p>
            </div>
          </div>
          <div style={{ height: barChartHeight }} className="w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải biểu đồ...
              </div>
            ) : weeklyStats.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Chưa có thói quen nào.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={weeklyStats}
                  layout="vertical"
                  margin={{ top: 4, right: 20, bottom: 4, left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} opacity={0.25} />
                  <XAxis type="number" domain={[0, 100]} unit="%" fontSize={11} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    fontSize={11}
                    tick={{ fill: 'currentColor' }}
                  />
                  <Tooltip
                    formatter={(val: number, _name, props) => [
                      `${val}% (${props.payload.completedDays}/${props.payload.targetDays} ngày)`,
                      'Đạt được',
                    ]}
                  />
                  <Bar dataKey="percent" radius={[0, 6, 6, 0]} barSize={20}>
                    {weeklyStats.map((entry) => (
                      <Cell key={entry.habitId} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Xu hướng hoàn thành theo tháng (%)</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Tỷ lệ phần trăm tổng thói quen đạt được mỗi ngày
              </p>
            </div>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs outline-none"
            />
          </div>
          <div style={{ height: barChartHeight }} className="w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải biểu đồ...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyTrend} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="day" fontSize={10} />
                  <YAxis domain={[0, 100]} unit="%" fontSize={11} />
                  <Tooltip
                    formatter={(val: number, _name, props) => [
                      `${val}% (${props.payload.completedCount}/${props.payload.totalHabits} thói quen)`,
                      'Hoàn thành',
                    ]}
                    labelFormatter={(lbl) => `Ngày ${lbl}`}
                  />
                  <Line
                    type="monotone"
                    dataKey="percent"
                    stroke="#2f6f5e"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Bảng tick từng ngày trong tuần */}
      <section className="animate-fade-up overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Đánh dấu thói quen hằng ngày</h2>
            <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
              {format(weekDates[0], 'dd/MM')} – {format(weekDates[6], 'dd/MM/yyyy')}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, -7))}
              className="rounded-lg border p-1.5 hover:bg-[var(--surface-muted)]"
              aria-label="Tuần trước"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor(startOfWeek(new Date(), { weekStartsOn: 1 }))}
              className="rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Tuần này
            </button>
            <button
              type="button"
              onClick={() => setWeekAnchor((d) => addDays(d, 7))}
              className="rounded-lg border p-1.5 hover:bg-[var(--surface-muted)]"
              aria-label="Tuần sau"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-xs">
            <thead>
              <tr className="border-b bg-[var(--surface-muted)]/50 text-[var(--text-muted)]">
                <th className="px-4 py-2.5 text-left font-medium">Thói quen</th>
                {weekDates.map((d, idx) => {
                  const dStr = formatLocalDateStr(d);
                  const isToday = dStr === todayStr;
                  return (
                    <th key={dStr} className="w-16 px-2 py-2.5 text-center font-medium">
                      <div className={cn(isToday && 'text-[var(--accent)]')}>
                        {WEEKDAY_SHORT[idx]}
                      </div>
                      <div
                        className={cn(
                          'mx-auto mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px]',
                          isToday && 'bg-[var(--accent)] font-semibold text-white'
                        )}
                      >
                        {format(d, 'd')}
                      </div>
                    </th>
                  );
                })}
                <th className="w-24 px-3 py-2.5 text-center font-medium">Tuần này</th>
                <th className="w-20 px-3 py-2.5 text-right font-medium">Sửa</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {habits.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-[var(--text-muted)]">
                    Chưa có thói quen nào. Bấm &ldquo;+ Thêm thói quen&rdquo; để bắt đầu.
                  </td>
                </tr>
              ) : (
                habits.map((habit) => {
                  const stat = weeklyStats.find((s) => s.habitId === habit.id);
                  return (
                    <tr
                      key={habit.id}
                      className="transition hover:bg-[var(--surface-muted)]/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            style={{ backgroundColor: `${habit.color}20`, color: habit.color }}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                          >
                            {renderAppIcon(habit.icon, 'h-4 w-4')}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium">{habit.name}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                              <span className="rounded-full bg-[var(--surface-muted)] px-2 py-0.2">
                                {formatHabitFrequency(habit.weekly_target)}
                              </span>
                              {habit.linked_source && (
                                <span
                                  title={LINKED_SOURCE_LABELS[habit.linked_source]}
                                  className="inline-flex items-center gap-0.5 rounded-full bg-[var(--accent-soft)] px-2 py-0.2 text-[var(--accent)]"
                                >
                                  <Link2 className="h-2.5 w-2.5" /> Liên kết Lịch
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {weekDateStrs.map((dStr) => {
                        const status = isHabitCompletedOnDate(
                          habit,
                          dStr,
                          habitLogs,
                          events,
                          waterLogs,
                          profile
                        );
                        const tickKey = `${habit.id}:${dStr}`;
                        return (
                          <td key={dStr} className="px-2 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleToggleDay(habit, dStr, status.completed)}
                              title={
                                status.completed
                                  ? status.source === 'calendar'
                                    ? 'Hoàn thành (đồng bộ từ Lịch) — bấm để bỏ chọn'
                                    : 'Đã hoàn thành — bấm để bỏ chọn'
                                  : 'Chưa hoàn thành — bấm để đánh dấu'
                              }
                              style={
                                status.completed
                                  ? { backgroundColor: habit.color, borderColor: habit.color }
                                  : undefined
                              }
                              className={cn(
                                'mx-auto flex h-7 w-7 items-center justify-center rounded-lg border-2 transition hover:scale-105',
                                status.completed
                                  ? 'text-white shadow-xs'
                                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]',
                                justTickedKey === tickKey && 'animate-check-pop'
                              )}
                            >
                              {status.completed && <Check className="h-4 w-4 stroke-[3]" />}
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-3 py-3 text-center">
                        <div className="text-xs font-semibold tabular-nums">
                          {stat?.percent ?? 0}%
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {stat?.completedDays ?? 0}/{stat?.targetDays ?? habit.weekly_target} ngày
                        </div>
                      </td>

                      <td className="px-3 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(habit)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                            aria-label="Sửa"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteHabit(habit.id);
                              pushToast('Đã xóa thói quen.', 'info');
                            }}
                            className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                            aria-label="Xóa"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Hộp thoại thêm / sửa thói quen */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Chỉnh sửa thói quen' : 'Thêm thói quen mới'}
        size="md"
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Tên thói quen</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Đọc sách 20 phút, Uống đủ nước..."
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium">Biểu tượng</label>
            <IconPicker
              value={icon}
              onChange={(val) => setIcon(val || 'flame')}
              allowClear={false}
              accentColor={color}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium">Màu sắc</label>
            <div className="flex flex-wrap items-center gap-2">
              {GOOGLE_EVENT_COLORS.map((swatch) => {
                const active = color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setColor(swatch.hex)}
                    style={{ backgroundColor: swatch.hex }}
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full transition hover:scale-110',
                      active && 'ring-2 ring-offset-2 ring-[var(--text)]'
                    )}
                    title={swatch.name}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border bg-transparent"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Tần suất trong tuần</label>
              <select
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(Number(e.target.value))}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                <option value={7}>Hằng ngày (7 ngày/tuần)</option>
                <option value={6}>6 ngày/tuần</option>
                <option value={5}>5 ngày/tuần</option>
                <option value={4}>4 ngày/tuần</option>
                <option value={3}>3 ngày/tuần</option>
                <option value={2}>2 ngày/tuần</option>
                <option value={1}>1 ngày/tuần</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Liên kết Lịch trung tâm (tùy chọn)
              </label>
              <select
                value={linkedSource ?? ''}
                onChange={(e) =>
                  setLinkedSource((e.target.value || null) as HabitLinkedSource)
                }
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                <option value="">Không liên kết (tick thủ công)</option>
                <option value="water_goal">Uống đủ nước</option>
                <option value="meditation">Tập thiền</option>
                <option value="sleep_early">Ngủ sớm</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              {editingHabit ? 'Lưu thay đổi' : 'Tạo thói quen'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
