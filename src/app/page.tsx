'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { vi } from 'date-fns/locale';
import {
  ChevronLeft,
  ChevronRight,
  Droplets,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { EventModal } from '@/components/calendar/EventModal';
import { WaterModal } from '@/components/calendar/WaterModal';
import type { CalendarEvent, EventType, QuickAddType } from '@/types/database';
import {
  EVENT_TYPE_CONFIG,
  cn,
  formatCurrencyVND,
  formatLocalDateStr,
  formatTimeHHMM,
} from '@/lib/utils';

type ViewMode = 'week' | 'day' | 'month';

const QUICK_ADD_ITEMS: Array<{ type: QuickAddType; label: string; hint: string }> = [
  { type: 'meditation', label: 'Tập thiền', hint: '10 phút · Mở trang Thiền' },
  { type: 'workout', label: 'Tập thể dục', hint: '60 phút · Ảnh & đường dẫn' },
  { type: 'meal', label: 'Bữa ăn trong ngày', hint: '30 phút · AI tính dinh dưỡng' },
  { type: 'water', label: 'Lượng nước uống', hint: 'Không khung giờ · 250ml–1L' },
  { type: 'fixed_schedule', label: 'Lịch học / làm cố định', hint: 'Tùy chọn · Có giá tiền' },
  { type: 'self_study', label: 'Thời gian tự học', hint: 'Gắn To-do & Pomodoro' },
  { type: 'sleep', label: 'Giấc ngủ', hint: 'Tự đánh giá 4 trạng thái' },
];

const HOURS = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00 - 23:00
const HOUR_HEIGHT = 56; // px per hour

export default function CalendarPage() {
  const { events, waterLogs, profile, addWaterLog, pushToast } = useAppData();
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [createEventType, setCreateEventType] = useState<EventType>('self_study');
  const [createStartIso, setCreateStartIso] = useState<string | undefined>(undefined);

  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [waterDefaultDate, setWaterDefaultDate] = useState<string>(formatLocalDateStr());

  const today = new Date();
  const todayStr = formatLocalDateStr(today);

  const visibleDays = useMemo(() => {
    if (viewMode === 'day') return [anchorDate];
    if (viewMode === 'week') {
      const start = startOfWeek(anchorDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
    const result: Date[] = [];
    let cursor = start;
    while (cursor <= end) {
      result.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return result;
  }, [anchorDate, viewMode]);

  const waterByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of waterLogs) {
      map.set(w.log_date, (map.get(w.log_date) ?? 0) + w.volume_ml);
    }
    return map;
  }, [waterLogs]);

  const todayExpense = useMemo(() => {
    return (
      events
        .filter((e) => formatLocalDateStr(new Date(e.start_at)) === todayStr)
        .reduce((sum, e) => sum + e.cost_amount, 0) +
      waterLogs
        .filter((w) => w.log_date === todayStr)
        .reduce((sum, w) => sum + w.cost_amount, 0)
    );
  }, [events, waterLogs, todayStr]);

  const navigate = (direction: -1 | 1) => {
    if (viewMode === 'day') setAnchorDate((d) => addDays(d, direction));
    else if (viewMode === 'week') setAnchorDate((d) => addDays(d, direction * 7));
    else setAnchorDate((d) => addMonths(d, direction));
  };

  const openQuickAdd = (type: QuickAddType, startIso?: string, dateStr?: string) => {
    setQuickMenuOpen(false);
    if (type === 'water') {
      setWaterDefaultDate(dateStr || formatLocalDateStr(anchorDate));
      setWaterModalOpen(true);
      return;
    }
    setEditingEvent(null);
    setCreateEventType(type);
    setCreateStartIso(startIso);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    setEditingEvent(ev);
    setEventModalOpen(true);
  };

  const quickAddWater = (dateStr: string, ml: number) => {
    addWaterLog({
      log_date: dateStr,
      drink_type: 'Nước lọc',
      volume_ml: ml,
      calories_kcal: 0,
      sugar_g: 0,
      cost_amount: 0,
      note: 'Thêm nhanh từ đầu cột Lịch',
      is_ai_estimated: false,
    });
    pushToast(`+${ml} ml nước lọc cho ngày ${dateStr}`, 'success');
  };

  const getEventsForDay = (day: Date): CalendarEvent[] => {
    const dayStr = formatLocalDateStr(day);
    return events
      .filter((ev) => {
        const startStr = formatLocalDateStr(new Date(ev.start_at));
        const endStr = formatLocalDateStr(new Date(ev.end_at));
        return startStr === dayStr || (ev.event_type === 'sleep' && endStr === dayStr);
      })
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  };

  const headingLabel =
    viewMode === 'month'
      ? format(anchorDate, 'MMMM yyyy', { locale: vi })
      : viewMode === 'day'
        ? format(anchorDate, 'EEEE, dd/MM/yyyy', { locale: vi })
        : `Tuần ${format(visibleDays[0], 'dd/MM')} – ${format(visibleDays[6], 'dd/MM/yyyy')}`;

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-5">
      {/* Thanh công cụ đầu trang */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold capitalize tracking-tight">{headingLabel}</h1>
          <div className="flex items-center rounded-lg border bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-md p-1.5 hover:bg-[var(--surface-muted)]"
              aria-label="Khoảng trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              className="px-2.5 text-xs font-medium hover:text-[var(--accent)]"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="rounded-md p-1.5 hover:bg-[var(--surface-muted)]"
              aria-label="Khoảng sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs">
            <Wallet className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-[var(--text-muted)]">Chi hôm nay:</span>
            <Link href="/finance" className="font-semibold hover:underline">
              {formatCurrencyVND(todayExpense)}
            </Link>
          </div>

          <div className="grid grid-cols-3 rounded-lg border bg-[var(--surface)] p-0.5 text-xs">
            {([
              { id: 'day', label: 'Ngày' },
              { id: 'week', label: 'Tuần' },
              { id: 'month', label: 'Tháng' },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewMode(item.id)}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition',
                  viewMode === item.id
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chú thích màu pastel */}
      <div className="mb-3 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
        {(Object.keys(EVENT_TYPE_CONFIG) as EventType[]).map((type) => (
          <span key={type} className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', EVENT_TYPE_CONFIG[type].dotClass)} />
            {EVENT_TYPE_CONFIG[type].label}
          </span>
        ))}
      </div>

      {/* Chế độ xem TUẦN hoặc NGÀY (có thanh nước uống đầu mỗi cột + lưới giờ) */}
      {(viewMode === 'week' || viewMode === 'day') && (
        <div className="overflow-x-auto rounded-2xl border bg-[var(--surface)] shadow-xs">
          <div className={viewMode === 'week' ? 'min-w-[820px]' : 'w-full'}>
            {/* Hàng tiêu đề ngày + thanh nước uống */}
            <div
              className="grid border-b"
              style={{
                gridTemplateColumns:
                  viewMode === 'week' ? '56px repeat(7, minmax(0, 1fr))' : '56px 1fr',
              }}
            >
              <div className="border-r p-2 text-center text-[10px] text-[var(--text-muted)]">
                Giờ
              </div>
              {visibleDays.map((day) => {
                const dayStr = formatLocalDateStr(day);
                const isToday = isSameDay(day, today);
                const waterTotal = waterByDate.get(dayStr) ?? 0;
                const waterPct = Math.min(
                  100,
                  Math.round((waterTotal / profile.daily_water_goal_ml) * 100)
                );
                return (
                  <div
                    key={dayStr}
                    className={cn(
                      'border-r p-2 last:border-r-0',
                      isToday && 'bg-[var(--accent-soft)]/50'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] capitalize text-[var(--text-muted)]">
                        {format(day, 'EEE', { locale: vi })}
                      </span>
                      <span
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                          isToday && 'bg-[var(--accent)] text-white'
                        )}
                      >
                        {format(day, 'd')}
                      </span>
                    </div>
                    {/* Thanh nước uống gọn đầu cột */}
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="inline-flex items-center gap-0.5 text-sky-700 dark:text-sky-300">
                          <Droplets className="h-2.5 w-2.5" />
                          {waterTotal}/{profile.daily_water_goal_ml}ml
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => quickAddWater(dayStr, 250)}
                            title="Thêm nhanh 250ml nước lọc"
                            className="rounded border px-1 text-[9px] hover:bg-sky-50 dark:hover:bg-sky-950"
                          >
                            +250
                          </button>
                          <button
                            type="button"
                            onClick={() => openQuickAdd('water', undefined, dayStr)}
                            title="Chọn loại nước khác"
                            className="rounded border px-1 text-[9px] hover:bg-sky-50 dark:hover:bg-sky-950"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                        <div
                          className="h-full rounded-full bg-sky-500 transition-all"
                          style={{ width: `${waterPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Lưới giờ 06:00 -> 23:00 */}
            <div
              className="relative grid"
              style={{
                gridTemplateColumns:
                  viewMode === 'week' ? '56px repeat(7, minmax(0, 1fr))' : '56px 1fr',
                height: HOURS.length * HOUR_HEIGHT,
              }}
            >
              {/* Cột mốc giờ */}
              <div className="relative border-r">
                {HOURS.map((hour, idx) => (
                  <div
                    key={hour}
                    className="border-b pr-2 pt-1 text-right text-[10px] text-[var(--text-muted)] last:border-b-0"
                    style={{ height: HOUR_HEIGHT }}
                    data-hour={idx}
                  >
                    {String(hour).padStart(2, '0')}:00
                  </div>
                ))}
              </div>

              {/* Các cột ngày */}
              {visibleDays.map((day) => {
                const dayStr = formatLocalDateStr(day);
                const dayEvents = getEventsForDay(day);
                const isToday = isSameDay(day, today);
                const minStartHour = HOURS[0];
                const maxEndHour = HOURS[HOURS.length - 1] + 1;

                return (
                  <div
                    key={dayStr}
                    className={cn(
                      'relative border-r last:border-r-0',
                      isToday && 'bg-[var(--accent-soft)]/20'
                    )}
                  >
                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        onClick={() => {
                          const clicked = new Date(
                            day.getFullYear(),
                            day.getMonth(),
                            day.getDate(),
                            hour,
                            0
                          );
                          openQuickAdd('self_study', clicked.toISOString(), dayStr);
                        }}
                        className="cursor-pointer border-b transition hover:bg-[var(--surface-muted)]/60 last:border-b-0"
                        style={{ height: HOUR_HEIGHT }}
                        title="Bấm để thêm sự kiện vào khung giờ này"
                      />
                    ))}

                    {/* Hiển thị các khối sự kiện */}
                    {dayEvents.map((ev) => {
                      const s = new Date(ev.start_at);
                      const e = new Date(ev.end_at);
                      const isOvernightWakePart =
                        ev.event_type === 'sleep' && formatLocalDateStr(s) !== dayStr;
                      const startFloat = isOvernightWakePart
                        ? minStartHour
                        : s.getHours() + s.getMinutes() / 60;
                      const endFloat =
                        ev.event_type === 'sleep' && formatLocalDateStr(e) !== dayStr
                          ? maxEndHour
                          : e.getHours() + e.getMinutes() / 60;

                      const clampedStart = Math.max(minStartHour, Math.min(maxEndHour - 0.5, startFloat));
                      const clampedEnd = Math.max(clampedStart + 0.45, Math.min(maxEndHour, endFloat));

                      const top = (clampedStart - minStartHour) * HOUR_HEIGHT;
                      const height = Math.max(24, (clampedEnd - clampedStart) * HOUR_HEIGHT);
                      const cfg = EVENT_TYPE_CONFIG[ev.event_type];

                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditEvent(ev);
                          }}
                          style={{ top: top + 1, height: height - 2 }}
                          className={cn(
                            'absolute inset-x-1 z-10 overflow-hidden rounded-lg border px-2 py-1 text-left transition hover:brightness-95',
                            cfg.cardClass
                          )}
                        >
                          <div className="truncate text-[11px] font-semibold leading-tight">
                            {ev.title}
                          </div>
                          {height >= 36 && (
                            <div className="mt-0.5 flex items-center justify-between gap-1 truncate text-[10px] opacity-80">
                              <span>
                                {formatTimeHHMM(ev.start_at)}–{formatTimeHHMM(ev.end_at)}
                              </span>
                              {ev.cost_amount > 0 && (
                                <span className="font-medium">
                                  {Math.round(ev.cost_amount / 1000)}k
                                </span>
                              )}
                            </div>
                          )}
                          {height >= 58 && ev.meal && (
                            <div className="mt-0.5 truncate text-[10px] opacity-80">
                              {ev.meal.calories_kcal} kcal
                            </div>
                          )}
                          {height >= 58 && !ev.meal && ev.journal_note && (
                            <div className="mt-0.5 truncate text-[10px] opacity-75">
                              {ev.journal_note}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Chế độ xem THÁNG */}
      {viewMode === 'month' && (
        <div className="overflow-hidden rounded-2xl border bg-[var(--surface)]">
          <div className="grid grid-cols-7 border-b bg-[var(--surface-muted)]/60 text-center text-[11px] font-medium text-[var(--text-muted)]">
            {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {visibleDays.map((day) => {
              const dayStr = formatLocalDateStr(day);
              const dayEvents = getEventsForDay(day);
              const inMonth = isSameMonth(day, anchorDate);
              const isToday = isSameDay(day, today);
              const waterTotal = waterByDate.get(dayStr) ?? 0;

              return (
                <div
                  key={dayStr}
                  onClick={() => {
                    setAnchorDate(day);
                    setViewMode('day');
                  }}
                  className={cn(
                    'min-h-[92px] cursor-pointer border-b border-r p-1.5 transition hover:bg-[var(--surface-muted)]/50',
                    !inMonth && 'opacity-45'
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={cn(
                        'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium',
                        isToday && 'bg-[var(--accent)] text-white'
                      )}
                    >
                      {format(day, 'd')}
                    </span>
                    {waterTotal > 0 && (
                      <span className="text-[9px] text-sky-600 dark:text-sky-300">
                        {waterTotal >= 1000 ? `${(waterTotal / 1000).toFixed(1)}L` : `${waterTotal}ml`}
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <div
                        key={ev.id}
                        className={cn(
                          'truncate rounded border px-1 py-0.5 text-[10px]',
                          EVENT_TYPE_CONFIG[ev.event_type].cardClass
                        )}
                      >
                        {ev.title}
                      </div>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-[10px] text-[var(--text-muted)]">
                        +{dayEvents.length - 3} mục khác
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tóm tắt nhanh các mục hôm nay */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Link
          href="/nutrition"
          className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:border-[var(--accent)]"
        >
          <div>
            <div className="text-[var(--text-muted)]">Nước uống hôm nay</div>
            <div className="mt-0.5 text-base font-semibold">
              {(waterByDate.get(todayStr) ?? 0).toLocaleString('vi-VN')} /{' '}
              {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml
            </div>
          </div>
          <Droplets className="h-5 w-5 text-sky-500" />
        </Link>
        <Link
          href="/pomodoro"
          className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:border-[var(--accent)]"
        >
          <div>
            <div className="text-[var(--text-muted)]">Bữa ăn có AI hỗ trợ</div>
            <div className="mt-0.5 text-sm font-semibold">Mở phân tích dinh dưỡng</div>
          </div>
          <Sparkles className="h-5 w-5 text-emerald-600" />
        </Link>
        <Link
          href="/finance"
          className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:border-[var(--accent)]"
        >
          <div>
            <div className="text-[var(--text-muted)]">Chi tiêu ghi từ Lịch hôm nay</div>
            <div className="mt-0.5 text-base font-semibold">{formatCurrencyVND(todayExpense)}</div>
          </div>
          <Wallet className="h-5 w-5 text-amber-600" />
        </Link>
      </div>

      {/* Nút cộng nổi chọn 7 loại sự kiện */}
      <div className="fixed bottom-20 left-4 z-40 sm:bottom-6 sm:left-auto sm:right-6">
        {quickMenuOpen && (
          <div className="mb-2 w-72 overflow-hidden rounded-2xl border bg-[var(--surface)] p-1.5 shadow-xl">
            <div className="px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
              Thêm nhanh vào Lịch
            </div>
            {QUICK_ADD_ITEMS.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => openQuickAdd(item.type)}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition hover:bg-[var(--surface-muted)]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'h-2.5 w-2.5 rounded-full',
                      item.type === 'water'
                        ? 'bg-sky-500'
                        : EVENT_TYPE_CONFIG[item.type].dotClass
                    )}
                  />
                  <span className="font-medium">{item.label}</span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">{item.hint}</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setQuickMenuOpen((v) => !v)}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-[var(--accent)] px-5 text-sm font-medium text-white shadow-lg transition hover:opacity-95"
        >
          <Plus className={cn('h-5 w-5 transition', quickMenuOpen && 'rotate-45')} />
          <span>Thêm</span>
        </button>
      </div>

      <EventModal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        editingEvent={editingEvent}
        initialType={createEventType}
        initialStartIso={createStartIso}
      />

      <WaterModal
        open={waterModalOpen}
        onClose={() => setWaterModalOpen(false)}
        defaultDate={waterDefaultDate}
      />
    </div>
  );
}
