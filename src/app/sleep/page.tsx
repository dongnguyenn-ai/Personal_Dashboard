'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, Flame, Moon, Plus, Sparkles } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { EventModal } from '@/components/calendar/EventModal';
import { YearHeatmap } from '@/components/ui/YearHeatmap';
import { buildSleepYearData, computeSleepStats } from '@/lib/domain/sleep-analytics';
import { SLEEP_QUALITY_META, getSleepDurationHours } from '@/lib/domain/sleep-classifier';
import type { CalendarEvent, SleepQuality } from '@/types/database';
import { cn, formatLocalDateStr, formatTimeHHMM } from '@/lib/utils';

export default function SleepPage() {
  const { events, profile, updateProfile, pushToast } = useAppData();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const currentYear = new Date().getFullYear();
  const todayStr = formatLocalDateStr();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [rangeDays, setRangeDays] = useState<14 | 30>(14);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [createStartIso, setCreateStartIso] = useState<string | undefined>(undefined);

  const [bedtimeDraft, setBedtimeDraft] = useState(profile.target_bedtime);
  const [hoursDraft, setHoursDraft] = useState(profile.target_sleep_hours);

  useEffect(() => {
    setBedtimeDraft(profile.target_bedtime);
    setHoursDraft(profile.target_sleep_hours);
  }, [profile.target_bedtime, profile.target_sleep_hours]);

  const yearSleepMap = useMemo(
    () =>
      buildSleepYearData(
        events,
        selectedYear,
        profile.target_bedtime,
        profile.target_sleep_hours
      ),
    [events, selectedYear, profile.target_bedtime, profile.target_sleep_hours]
  );

  const stats = useMemo(
    () =>
      computeSleepStats(
        events,
        profile.target_sleep_hours,
        profile.target_bedtime,
        todayStr,
        rangeDays
      ),
    [events, profile.target_sleep_hours, profile.target_bedtime, todayStr, rangeDays]
  );

  const pieData = useMemo(
    () =>
      stats.distribution
        .filter((d) => d.count > 0)
        .map((d) => ({ name: d.shortLabel, value: d.count, color: d.color })),
    [stats.distribution]
  );

  const recentSleepLogs = useMemo(
    () =>
      events
        .filter((e) => e.event_type === 'sleep')
        .sort((a, b) => b.end_at.localeCompare(a.end_at))
        .slice(0, 12),
    [events]
  );

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      target_bedtime: bedtimeDraft || '23:30',
      target_sleep_hours: Math.max(4, Math.min(12, Number(hoursDraft) || 7.5)),
    });
    pushToast('Đã cập nhật mục tiêu giấc ngủ.', 'success');
  };

  const openSleepForDate = (dateStr: string) => {
    const existing = yearSleepMap.get(dateStr);
    if (existing) {
      setEditingEvent(existing.event);
      setCreateStartIso(undefined);
    } else {
      const [y, m, d] = dateStr.split('-').map(Number);
      const [tH, tM] = profile.target_bedtime.split(':').map((v) => Number(v) || 0);
      const bedDate = new Date(y, (m || 1) - 1, (d || 1) - (tH >= 12 ? 1 : 0), tH, tM);
      setEditingEvent(null);
      setCreateStartIso(bedDate.toISOString());
    }
    setModalOpen(true);
  };

  const openNewSleep = () => {
    setEditingEvent(null);
    setCreateStartIso(undefined);
    setModalOpen(true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6">
      {/* Đầu trang */}
      <div className="animate-fade-up flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Moon className="h-5 w-5 text-indigo-500" />
            Quản lý giấc ngủ
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Đồng bộ trực tiếp với các sự kiện Giấc ngủ trên Lịch trung tâm
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          >
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={openNewSleep}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-white shadow-xs transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Ghi giấc ngủ
          </button>
        </div>
      </div>

      {/* 4 thẻ chỉ số KPI */}
      <div className="animate-fade-up grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5 text-indigo-500" /> Thời lượng ngủ trung bình
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {stats.avgDurationHours} <span className="text-sm font-normal text-[var(--text-muted)]">giờ/đêm</span>
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            Mục tiêu: {profile.target_sleep_hours} giờ
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Moon className="h-3.5 w-3.5 text-sky-500" /> Đi ngủ & thức dậy TB
          </div>
          <div className="mt-1 text-xl font-semibold tabular-nums">
            {stats.avgBedtimeHHMM} → {stats.avgWakeHHMM}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            Giờ mục tiêu: {profile.target_bedtime}
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-emerald-500" /> Tỷ lệ ngủ chuẩn
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.onTimeEnoughPct}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            {stats.totalLoggedDays} đêm đã ghi nhận
          </div>
        </div>

        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Flame className="h-3.5 w-3.5 text-amber-500" /> Chuỗi ngủ chuẩn liên tiếp
          </div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {stats.currentStreak} <span className="text-sm font-normal text-[var(--text-muted)]">ngày</span>
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-muted)]">
            Đủ giấc & đúng giờ liên tục
          </div>
        </div>
      </div>

      {/* Bản đồ nhiệt 1 năm kiểu GitHub Contribution */}
      <section className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">
              Bản đồ nhiệt giấc ngủ năm {selectedYear}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Lấy cảm hứng từ biểu đồ đóng góp GitHub · Bấm vào ô ngày để sửa hoặc ghi thêm giấc ngủ
            </p>
          </div>
          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium">
            {yearSleepMap.size} đêm trong năm {selectedYear}
          </span>
        </div>

        <YearHeatmap
          year={selectedYear}
          onCellClick={openSleepForDate}
          getCellStyle={(dateStr) => {
            const entry = yearSleepMap.get(dateStr);
            if (!entry) {
              return {
                colorClass: 'bg-[var(--surface-muted)]',
                tooltip: `${dateStr}: Chưa ghi nhận giấc ngủ`,
              };
            }
            const meta = SLEEP_QUALITY_META[entry.quality];
            return {
              bgHex: meta.color,
              tooltip: `${dateStr}: ${entry.bedtimeHHMM} → ${entry.wakeHHMM} (${entry.durationHours}h) · ${meta.label}`,
            };
          }}
          legendItems={(Object.keys(SLEEP_QUALITY_META) as SleepQuality[]).map((q) => ({
            label: SLEEP_QUALITY_META[q].shortLabel,
            bgHex: SLEEP_QUALITY_META[q].color,
          }))}
        />
      </section>

      {/* Biểu đồ thời lượng & phân bố chất lượng */}
      <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
        <div className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Thời lượng ngủ gần đây</h2>
            <div className="flex rounded-lg border bg-[var(--surface-muted)]/60 p-0.5 text-[11px]">
              {([14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setRangeDays(days)}
                  className={cn(
                    'rounded-md px-2.5 py-0.5 font-medium transition',
                    rangeDays === days ? 'bg-[var(--surface)] shadow-xs' : 'text-[var(--text-muted)]'
                  )}
                >
                  {days} ngày
                </button>
              ))}
            </div>
          </div>

          <div className="h-64 w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải biểu đồ...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.recentSeries}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="label" fontSize={10} />
                  <YAxis fontSize={11} domain={[0, 11]} unit="h" />
                  <Tooltip
                    formatter={(val: number) => [`${val} giờ`, 'Thời lượng']}
                    labelFormatter={(lbl) => `Ngày ${lbl}`}
                  />
                  <ReferenceLine
                    y={profile.target_sleep_hours}
                    stroke="#10b981"
                    strokeDasharray="5 5"
                    label={{
                      value: `Mục tiêu ${profile.target_sleep_hours}h`,
                      position: 'insideTopRight',
                      fill: '#10b981',
                      fontSize: 10,
                    }}
                  />
                  <Bar dataKey="durationHours" radius={[5, 5, 0, 0]}>
                    {stats.recentSeries.map((item) => (
                      <Cell key={item.dateStr} fill={item.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="animate-fade-up rounded-2xl border bg-[var(--surface)] p-4">
          <h2 className="mb-3 text-sm font-semibold">Phân bố 4 trạng thái giấc ngủ</h2>
          <div className="h-64 w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải...
              </div>
            ) : pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Chưa có dữ liệu giấc ngủ.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => [`${val} đêm`, 'Số lượng']} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Chỉnh nhanh mục tiêu & Danh sách giấc ngủ gần đây */}
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <section className="rounded-2xl border bg-[var(--surface)]">
          <div className="border-b px-4 py-3 text-sm font-semibold">
            Lịch sử giấc ngủ gần đây
          </div>
          <div className="divide-y">
            {recentSleepLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có bản ghi giấc ngủ nào.
              </div>
            ) : (
              recentSleepLogs.map((ev) => {
                const quality = ev.sleep?.quality_label ?? 'on_time_enough';
                const meta = SLEEP_QUALITY_META[quality];
                const hours = getSleepDurationHours(ev.start_at, ev.end_at);
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      setEditingEvent(ev);
                      setCreateStartIso(undefined);
                      setModalOpen(true);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs transition hover:bg-[var(--surface-muted)]/50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--text)]">{ev.title}</span>
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px]', meta.badgeClass)}>
                          {meta.shortLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {formatTimeHHMM(ev.start_at)} → {formatTimeHHMM(ev.end_at)} ({ev.sleep?.wake_date || formatLocalDateStr(new Date(ev.end_at))})
                        {ev.journal_note ? ` · ${ev.journal_note}` : ''}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">{hours}h</span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        <form
          onSubmit={handleSaveTargets}
          className="h-fit space-y-3 rounded-2xl border bg-[var(--surface)] p-4"
        >
          <h3 className="text-sm font-semibold">Mục tiêu giấc ngủ</h3>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">
              Giờ đi ngủ mục tiêu
            </label>
            <input
              type="time"
              value={bedtimeDraft}
              onChange={(e) => setBedtimeDraft(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-1.5 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-muted)]">
              Số giờ ngủ mỗi đêm
            </label>
            <input
              type="number"
              min={4}
              max={12}
              step={0.5}
              value={hoursDraft}
              onChange={(e) => setHoursDraft(Number(e.target.value) || 7.5)}
              className="w-full rounded-lg border bg-transparent px-3 py-1.5 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-[var(--accent)] py-2 text-xs font-medium text-white hover:opacity-90"
          >
            Lưu mục tiêu
          </button>
        </form>
      </div>

      <EventModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingEvent={editingEvent}
        initialType="sleep"
        initialStartIso={createStartIso}
      />
    </div>
  );
}
