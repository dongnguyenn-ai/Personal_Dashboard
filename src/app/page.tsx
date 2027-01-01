'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Bell,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Menu,
  Moon,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { EventModal } from '@/components/calendar/EventModal';
import { WaterModal } from '@/components/calendar/WaterModal';
import { computeDraggedEventRange } from '@/lib/domain/calendar-drag';
import { getContrastTextColor, renderAppIcon } from '@/lib/icons';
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

const HOURS = Array.from({ length: 24 }, (_, i) => i); // 00:00 - 23:00
const HOUR_HEIGHT = 56; // px per hour

interface DragState {
  event: CalendarEvent;
  mode: 'move' | 'resize';
  pointerId: number;
  startX: number;
  startY: number;
  dayColWidth: number;
  deltaMinutes: number;
  deltaDays: number;
  active: boolean; // true sau khi di chuyển >5px
}

export default function CalendarPage() {
  const { events, waterLogs, profile, addWaterLog, saveEvent, pushToast } = useAppData();
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);

  const [enabledTypes, setEnabledTypes] = useState<Record<EventType, boolean>>({
    meditation: true,
    workout: true,
    meal: true,
    fixed_schedule: true,
    self_study: true,
    sleep: true,
  });

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [createEventType, setCreateEventType] = useState<EventType>('self_study');
  const [createStartIso, setCreateStartIso] = useState<string | undefined>(undefined);

  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [waterDefaultDate, setWaterDefaultDate] = useState<string>(formatLocalDateStr());

  const [dragState, setDragState] = useState<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Giờ hiện tại chỉ tính phía client để tránh lỗi hydration
  const [nowMinuteOfDay, setNowMinuteOfDay] = useState<number | null>(null);
  useEffect(() => {
    const updateNow = () => {
      const n = new Date();
      setNowMinuteOfDay(n.getHours() * 60 + n.getMinutes());
    };
    updateNow();
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Tự cuộn tới 07:00 khi mở lịch tuần/ngày
  useEffect(() => {
    if (viewMode === 'month' || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop = 7 * HOUR_HEIGHT - 16;
  }, [viewMode]);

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

  // Lịch nhỏ bên trái kiểu Google Calendar
  const miniMonthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(anchorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchorDate), { weekStartsOn: 1 });
    const days: Date[] = [];
    let cursor = start;
    while (cursor <= end) {
      days.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return days;
  }, [anchorDate]);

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
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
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

  const toggleEventTypeFilter = (type: EventType) => {
    setEnabledTypes((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  const getEventsForDay = (day: Date): CalendarEvent[] => {
    const dayStr = formatLocalDateStr(day);
    return events
      .filter((ev) => {
        if (!enabledTypes[ev.event_type]) return false;
        const startStr = formatLocalDateStr(new Date(ev.start_at));
        const endStr = formatLocalDateStr(new Date(ev.end_at));
        return startStr === dayStr || (ev.event_type === 'sleep' && endStr === dayStr);
      })
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  };

  // Xử lý kéo thả di chuyển & thay đổi thời lượng sự kiện bằng Pointer Events
  const beginDrag = (
    e: React.PointerEvent,
    ev: CalendarEvent,
    mode: 'move' | 'resize'
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const gridRect = gridContainerRef.current?.getBoundingClientRect();
    const colCount = viewMode === 'week' ? 7 : 1;
    const dayColWidth = gridRect ? Math.max(80, (gridRect.width - 56) / colCount) : 140;

    setDragState({
      event: ev,
      mode,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      dayColWidth,
      deltaMinutes: 0,
      deltaDays: 0,
      active: false,
    });
  };

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      const movedEnough = dragState.active || Math.hypot(dx, dy) > 5;
      const deltaMinutes = (dy / HOUR_HEIGHT) * 60;
      const deltaDays =
        dragState.mode === 'move' && viewMode === 'week'
          ? Math.round(dx / dragState.dayColWidth)
          : 0;

      if (!movedEnough) return;
      setDragState((prev) =>
        prev ? { ...prev, active: true, deltaMinutes, deltaDays } : null
      );
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== dragState.pointerId) return;
      if (dragState.active) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);
        const nextRange = computeDraggedEventRange(
          dragState.event.start_at,
          dragState.event.end_at,
          dragState.mode,
          dragState.deltaMinutes,
          dragState.deltaDays
        );
        if (
          nextRange.start_at !== dragState.event.start_at ||
          nextRange.end_at !== dragState.event.end_at
        ) {
          saveEvent({
            ...dragState.event,
            start_at: nextRange.start_at,
            end_at: nextRange.end_at,
          });
          pushToast(
            `Đã đổi giờ "${dragState.event.title}" → ${formatTimeHHMM(nextRange.start_at)}–${formatTimeHHMM(nextRange.end_at)}`,
            'success'
          );
        }
      }
      setDragState(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragState, viewMode, saveEvent, pushToast]);

  const headingLabel =
    viewMode === 'month'
      ? format(anchorDate, 'MMMM yyyy', { locale: vi })
      : viewMode === 'day'
        ? format(anchorDate, 'EEEE, dd/MM/yyyy', { locale: vi })
        : format(anchorDate, 'MMMM yyyy', { locale: vi });

  return (
    <div className="mx-auto max-w-[1440px] px-3 py-3 sm:px-5 sm:py-4">
      {/* Thanh công cụ phong cách Google Calendar */}
      <div className="animate-fade-up mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="hidden h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] xl:flex"
            aria-label="Ẩn/hiện lịch nhỏ"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setAnchorDate(new Date())}
            className="rounded-full border bg-[var(--surface)] px-4 py-1.5 text-xs font-medium shadow-xs transition hover:bg-[var(--surface-muted)]"
          >
            Hôm nay
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-[var(--surface-muted)]"
              aria-label="Khoảng trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="flex h-8 w-8 items-center justify-center rounded-full transition hover:bg-[var(--surface-muted)]"
              aria-label="Khoảng sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h1 className="text-lg font-semibold capitalize tracking-tight sm:text-xl">
            {headingLabel}
          </h1>
          {viewMode === 'week' && (
            <span className="hidden rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)] sm:inline">
              {format(visibleDays[0], 'dd/MM')} – {format(visibleDays[6], 'dd/MM')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-full border bg-[var(--surface)] px-3 py-1.5 text-xs shadow-xs">
            <Wallet className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-[var(--text-muted)]">Chi hôm nay:</span>
            <Link href="/finance" className="font-semibold hover:underline">
              {formatCurrencyVND(todayExpense)}
            </Link>
          </div>

          <div className="grid grid-cols-3 rounded-full border bg-[var(--surface)] p-0.5 text-xs shadow-xs">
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
                  'rounded-full px-3.5 py-1 font-medium transition',
                  viewMode === item.id
                    ? 'bg-[var(--accent)] text-white shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex gap-4">
        {/* Thanh bên trái kiểu Google Calendar: nút Tạo + lịch tháng nhỏ + lọc loại lịch */}
        {sidebarOpen && (
          <aside className="animate-fade-up hidden w-56 shrink-0 space-y-4 xl:block">
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickMenuOpen((v) => !v)}
                className="flex w-full items-center gap-2.5 rounded-2xl border bg-[var(--surface)] px-4 py-3 text-sm font-medium shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
              >
                <Plus
                  className={cn(
                    'h-5 w-5 text-[var(--accent)] transition-transform duration-200',
                    quickMenuOpen && 'rotate-45'
                  )}
                />
                <span>Tạo sự kiện</span>
              </button>

              {quickMenuOpen && (
                <div className="animate-pop-in absolute left-0 top-14 z-40 w-72 overflow-hidden rounded-2xl border bg-[var(--surface)] p-1.5 shadow-xl">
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
            </div>

            {/* Lịch tháng thu nhỏ */}
            <div className="rounded-2xl border bg-[var(--surface)] p-3 shadow-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold capitalize">
                  {format(anchorDate, 'MMMM yyyy', { locale: vi })}
                </span>
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addMonths(d, -1))}
                    className="rounded-full p-1 hover:bg-[var(--surface-muted)]"
                    aria-label="Tháng trước"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addMonths(d, 1))}
                    className="rounded-full p-1 hover:bg-[var(--surface-muted)]"
                    aria-label="Tháng sau"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px] text-[var(--text-muted)]">
                {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
                  <div key={d} className="py-0.5 font-medium">
                    {d}
                  </div>
                ))}
                {miniMonthDays.map((day) => {
                  const isToday = isSameDay(day, today);
                  const isSelected = isSameDay(day, anchorDate);
                  const inMonth = isSameMonth(day, anchorDate);
                  return (
                    <button
                      key={formatLocalDateStr(day)}
                      type="button"
                      onClick={() => setAnchorDate(day)}
                      className={cn(
                        'mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] transition',
                        !inMonth && 'opacity-35',
                        isToday && 'bg-[var(--accent)] font-semibold text-white',
                        !isToday && isSelected && 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]',
                        !isToday && !isSelected && 'hover:bg-[var(--surface-muted)]'
                      )}
                    >
                      {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bộ lọc loại sự kiện kiểu "My calendars" */}
            <div className="rounded-2xl border bg-[var(--surface)] p-3 shadow-xs">
              <div className="mb-2 text-xs font-semibold">Lịch của tôi</div>
              <div className="space-y-1.5">
                {(Object.keys(EVENT_TYPE_CONFIG) as EventType[]).map((type) => {
                  const cfg = EVENT_TYPE_CONFIG[type];
                  const checked = enabledTypes[type];
                  return (
                    <label
                      key={type}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs transition hover:bg-[var(--surface-muted)]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEventTypeFilter(type)}
                        className="sr-only"
                      />
                      <span
                        style={{
                          backgroundColor: checked ? cfg.hex : 'transparent',
                          borderColor: cfg.hex,
                        }}
                        className="flex h-3.5 w-3.5 items-center justify-center rounded border-2 text-[9px] text-white transition"
                      >
                        {checked ? '✓' : ''}
                      </span>
                      <span className={cn(!checked && 'text-[var(--text-muted)] line-through')}>
                        {cfg.label}
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2.5 border-t pt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
                Mẹo: Kéo thân sự kiện để dời ngày/giờ, kéo cạnh dưới để đổi thời lượng (bước 15 phút).
              </p>
            </div>
          </aside>
        )}

        {/* Khung lịch chính */}
        <div className="min-w-0 flex-1 space-y-3">
          {/* Chú thích màu rút gọn cho màn nhỏ */}
          <div className="flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)] xl:hidden">
            {(Object.keys(EVENT_TYPE_CONFIG) as EventType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => toggleEventTypeFilter(type)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border bg-[var(--surface)] px-2.5 py-0.5 transition',
                  !enabledTypes[type] && 'opacity-40 line-through'
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', EVENT_TYPE_CONFIG[type].dotClass)} />
                {EVENT_TYPE_CONFIG[type].label}
              </button>
            ))}
          </div>

          {/* Chế độ xem TUẦN hoặc NGÀY (lưới 24 giờ đầy đủ, kéo thả di chuyển & đổi độ dài) */}
          {(viewMode === 'week' || viewMode === 'day') && (
            <div className="animate-fade-up overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs">
              <div className="overflow-x-auto">
                <div className={viewMode === 'week' ? 'min-w-[820px]' : 'w-full'}>
                  {/* Hàng tiêu đề ngày + thanh nước uống */}
                  <div
                    className="grid border-b bg-[var(--surface)]"
                    style={{
                      gridTemplateColumns:
                        viewMode === 'week' ? '56px repeat(7, minmax(0, 1fr))' : '56px 1fr',
                    }}
                  >
                    <div className="border-r p-2 text-center text-[10px] text-[var(--text-muted)]">
                      GMT+7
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
                            'border-r px-2 py-2.5 last:border-r-0',
                            isToday && 'bg-[var(--accent-soft)]/45'
                          )}
                        >
                          <div className="flex flex-col items-center">
                            <span
                              className={cn(
                                'text-[10px] font-medium uppercase tracking-wide',
                                isToday ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                              )}
                            >
                              {format(day, 'EEE', { locale: vi })}
                            </span>
                            <span
                              className={cn(
                                'mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition',
                                isToday && 'bg-[var(--accent)] text-white shadow-sm'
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
                                {waterTotal >= 1000
                                  ? `${(waterTotal / 1000).toFixed(1)}L`
                                  : `${waterTotal}ml`}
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
                                className="h-full rounded-full bg-sky-500 transition-all duration-300"
                                style={{ width: `${waterPct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Vùng cuộn lưới giờ 00:00 -> 23:00 */}
                  <div
                    ref={scrollContainerRef}
                    className="max-h-[68vh] overflow-y-auto"
                  >
                    <div
                      ref={gridContainerRef}
                      className="relative grid select-none"
                      style={{
                        gridTemplateColumns:
                          viewMode === 'week' ? '56px repeat(7, minmax(0, 1fr))' : '56px 1fr',
                        height: HOURS.length * HOUR_HEIGHT,
                      }}
                    >
                      {/* Cột mốc giờ */}
                      <div className="relative border-r">
                        {HOURS.map((hour) => (
                          <div
                            key={hour}
                            className="border-b pr-2 pt-0.5 text-right text-[10px] text-[var(--text-muted)] last:border-b-0"
                            style={{ height: HOUR_HEIGHT }}
                          >
                            {hour === 0 ? '' : `${String(hour).padStart(2, '0')}:00`}
                          </div>
                        ))}
                      </div>

                      {/* Các cột ngày */}
                      {visibleDays.map((day) => {
                        const dayStr = formatLocalDateStr(day);
                        const dayEvents = getEventsForDay(day);
                        const isToday = isSameDay(day, today);
                        const minStartHour = 0;
                        const maxEndHour = 24;

                        return (
                          <div
                            key={dayStr}
                            className={cn(
                              'relative border-r last:border-r-0',
                              isToday && 'bg-[var(--accent-soft)]/15'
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
                                className="cursor-pointer border-b transition hover:bg-[var(--surface-muted)]/55 last:border-b-0"
                                style={{ height: HOUR_HEIGHT }}
                                title="Bấm để thêm sự kiện vào khung giờ này"
                              />
                            ))}

                            {/* Vạch đỏ giờ hiện tại kiểu Google Calendar */}
                            {isToday && nowMinuteOfDay !== null && (
                              <div
                                className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                                style={{ top: (nowMinuteOfDay / 60) * HOUR_HEIGHT }}
                              >
                                <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 shadow-xs" />
                                <div className="h-[2px] flex-1 bg-rose-500" />
                              </div>
                            )}

                            {/* Hiển thị các khối sự kiện */}
                            {dayEvents.map((ev) => {
                              const isDraggingThis =
                                dragState?.active && dragState.event.id === ev.id;
                              const previewRange = isDraggingThis
                                ? computeDraggedEventRange(
                                    ev.start_at,
                                    ev.end_at,
                                    dragState.mode,
                                    dragState.deltaMinutes,
                                    dragState.deltaDays
                                  )
                                : { start_at: ev.start_at, end_at: ev.end_at };

                              const s = new Date(previewRange.start_at);
                              const e = new Date(previewRange.end_at);
                              const isOvernightWakePart =
                                ev.event_type === 'sleep' &&
                                formatLocalDateStr(new Date(ev.start_at)) !== dayStr &&
                                !isDraggingThis;

                              const startFloat = isOvernightWakePart
                                ? minStartHour
                                : s.getHours() + s.getMinutes() / 60;
                              const endFloat =
                                ev.event_type === 'sleep' &&
                                formatLocalDateStr(new Date(ev.end_at)) !== dayStr &&
                                !isDraggingThis
                                  ? maxEndHour
                                  : e.getHours() + e.getMinutes() / 60;

                              const clampedStart = Math.max(
                                minStartHour,
                                Math.min(maxEndHour - 0.25, startFloat)
                              );
                              const clampedEnd = Math.max(
                                clampedStart + 0.35,
                                Math.min(maxEndHour, endFloat)
                              );

                              const top = (clampedStart - minStartHour) * HOUR_HEIGHT;
                              const height = Math.max(
                                22,
                                (clampedEnd - clampedStart) * HOUR_HEIGHT
                              );
                              const cfg = EVENT_TYPE_CONFIG[ev.event_type];
                              const hasCustomColor = Boolean(ev.color);
                              const customText = ev.color
                                ? getContrastTextColor(ev.color)
                                : undefined;
                              const translateX =
                                isDraggingThis && dragState.mode === 'move' && viewMode === 'week'
                                  ? dragState.deltaDays * dragState.dayColWidth
                                  : 0;

                              return (
                                <div
                                  key={ev.id}
                                  role="button"
                                  tabIndex={0}
                                  onPointerDown={(event) => beginDrag(event, ev, 'move')}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openEditEvent(ev);
                                  }}
                                  onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                      event.preventDefault();
                                      openEditEvent(ev);
                                    }
                                  }}
                                  style={{
                                    top: top + 1,
                                    height: height - 2,
                                    transform: translateX ? `translateX(${translateX}px)` : undefined,
                                    backgroundColor: hasCustomColor ? ev.color! : undefined,
                                    borderColor: hasCustomColor ? ev.color! : undefined,
                                    color: customText,
                                  }}
                                  className={cn(
                                    'group absolute inset-x-1 z-10 cursor-grab overflow-hidden rounded-lg border px-2 py-1 text-left transition-shadow active:cursor-grabbing',
                                    !hasCustomColor && cfg.cardClass,
                                    isDraggingThis
                                      ? 'z-30 scale-[1.02] opacity-95 shadow-xl ring-2 ring-[var(--accent)]/50'
                                      : 'hover:shadow-md hover:brightness-[0.98]'
                                  )}
                                >
                                  <div className="flex items-center gap-1 text-[11px] font-semibold leading-tight">
                                    {ev.icon && (
                                      <span className="shrink-0 opacity-90">
                                        {renderAppIcon(ev.icon, 'h-3 w-3')}
                                      </span>
                                    )}
                                    <span className="truncate">{ev.title}</span>
                                    {ev.reminders && ev.reminders.length > 0 && (
                                      <Bell
                                        className="ml-auto h-2.5 w-2.5 shrink-0 opacity-75"
                                        aria-label={`${ev.reminders.length} thông báo`}
                                      />
                                    )}
                                  </div>
                                  {height >= 36 && (
                                    <div className="mt-0.5 flex items-center justify-between gap-1 truncate text-[10px] opacity-85">
                                      <span>
                                        {formatTimeHHMM(previewRange.start_at)}–
                                        {formatTimeHHMM(previewRange.end_at)}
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

                                  {/* Tay nắm cạnh dưới để kéo đổi thời lượng */}
                                  <div
                                    onPointerDown={(event) => beginDrag(event, ev, 'resize')}
                                    onClick={(event) => event.stopPropagation()}
                                    className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize touch-none opacity-0 transition group-hover:opacity-100"
                                    title="Kéo để thay đổi thời lượng"
                                  >
                                    <div className="mx-auto mt-0.5 h-1 w-8 rounded-full bg-current opacity-40" />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Chế độ xem THÁNG */}
          {viewMode === 'month' && (
            <div className="animate-fade-up overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs">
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
                        'min-h-[96px] cursor-pointer border-b border-r p-1.5 transition hover:bg-[var(--surface-muted)]/50',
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
                            {waterTotal >= 1000
                              ? `${(waterTotal / 1000).toFixed(1)}L`
                              : `${waterTotal}ml`}
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const hasCustom = Boolean(ev.color);
                          return (
                            <div
                              key={ev.id}
                              style={
                                hasCustom
                                  ? {
                                      backgroundColor: ev.color!,
                                      borderColor: ev.color!,
                                      color: getContrastTextColor(ev.color!),
                                    }
                                  : undefined
                              }
                              className={cn(
                                'flex items-center gap-1 truncate rounded border px-1 py-0.5 text-[10px]',
                                !hasCustom && EVENT_TYPE_CONFIG[ev.event_type].cardClass
                              )}
                            >
                              {ev.icon && (
                                <span className="shrink-0">
                                  {renderAppIcon(ev.icon, 'h-2.5 w-2.5')}
                                </span>
                              )}
                              <span className="truncate">{ev.title}</span>
                            </div>
                          );
                        })}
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
          <div className="grid gap-3 sm:grid-cols-3">
            <Link
              href="/nutrition"
              className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-xs"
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
              href="/sleep"
              className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-xs"
            >
              <div>
                <div className="text-[var(--text-muted)]">Theo dõi giấc ngủ</div>
                <div className="mt-0.5 text-sm font-semibold">Xem bản đồ nhiệt cả năm</div>
              </div>
              <Moon className="h-5 w-5 text-indigo-500" />
            </Link>
            <Link
              href="/habits"
              className="flex items-center justify-between rounded-xl border bg-[var(--surface)] px-4 py-3 text-xs transition hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-xs"
            >
              <div>
                <div className="text-[var(--text-muted)]">Thói quen hôm nay</div>
                <div className="mt-0.5 text-sm font-semibold">Mở bảng Habit Tracker</div>
              </div>
              <Sparkles className="h-5 w-5 text-emerald-600" />
            </Link>
          </div>
        </div>
      </div>

      {/* Nút cộng nổi cho màn hình nhỏ hơn xl */}
      <div className="fixed bottom-20 left-4 z-40 sm:bottom-6 sm:left-auto sm:right-6 xl:hidden">
        {quickMenuOpen && (
          <div className="animate-pop-in mb-2 w-72 overflow-hidden rounded-2xl border bg-[var(--surface)] p-1.5 shadow-xl">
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
