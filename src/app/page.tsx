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
  GripVertical,
  MapPin,
  Menu,
  Moon,
  Repeat,
  Sparkles,
  Wallet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { EventModal } from '@/components/calendar/EventModal';
import { EventTypeColorPopover } from '@/components/calendar/EventTypeColorPopover';
import { WaterModal } from '@/components/calendar/WaterModal';
import { LiquidAddButton } from '@/components/ui/LiquidAddButton';
import { stripNoteFormatting } from '@/components/ui/RichNoteEditor';
import {
  computeDragCreateRange,
  computeDraggedEventRange,
} from '@/lib/domain/calendar-drag';
import { expandRecurringEventsForRange } from '@/lib/domain/calendar-recurrence';
import { getContrastTextColor, renderAppIcon } from '@/lib/icons';
import type { CalendarEvent, EventType, QuickAddType } from '@/types/database';
import {
  BUILTIN_EVENT_TYPES,
  cn,
  formatCurrencyVND,
  formatLocalDateStr,
  formatTimeHHMM,
  getEventTypeConfig,
  orderEventTypeIds,
} from '@/lib/utils';

type ViewMode = 'week' | 'day' | 'month';

const QUICK_ADD_ITEMS: Array<{ type: QuickAddType; label: string }> = [
  { type: 'meditation', label: 'Tập thiền' },
  { type: 'workout', label: 'Tập thể dục' },
  { type: 'meal', label: 'Bữa ăn' },
  { type: 'water', label: 'Nước uống' },
  { type: 'fixed_schedule', label: 'Lịch cố định' },
  { type: 'self_study', label: 'Tự học' },
  { type: 'sleep', label: 'Giấc ngủ' },
  { type: 'entertainment', label: 'Giải trí' },
  { type: 'personal', label: 'Cá nhân' },
  { type: 'work', label: 'Công việc' },
  { type: 'social', label: 'Gặp gỡ' },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const ZOOM_KEY = 'personal-dashboard-calendar-hour-height';

interface DragState {
  event: CalendarEvent;
  mode: 'move' | 'resize';
  pointerId: number;
  startX: number;
  startY: number;
  dayColWidth: number;
  deltaMinutes: number;
  deltaDays: number;
  active: boolean;
}

interface CreateDragState {
  day: Date;
  dayStr: string;
  pointerId: number;
  startY: number;
  startRawMin: number;
  anchorMin: number;
  currentMin: number;
  active: boolean;
}

export default function CalendarPage() {
  const {
    events,
    waterLogs,
    profile,
    customEventTypes,
    addWaterLog,
    saveEvent,
    setEventTypeColor,
    setEventTypeOrder,
    pushToast,
  } = useAppData();

  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [hourHeight, setHourHeight] = useState(56);
  const [disabledTypes, setDisabledTypes] = useState<Set<string>>(new Set());

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [createEventType, setCreateEventType] = useState<EventType>('self_study');
  const [createStartIso, setCreateStartIso] = useState<string | undefined>(undefined);
  const [createEndIso, setCreateEndIso] = useState<string | undefined>(undefined);

  const [waterModalOpen, setWaterModalOpen] = useState(false);
  const [waterDefaultDate, setWaterDefaultDate] = useState<string>(formatLocalDateStr());

  const [dragState, setDragState] = useState<DragState | null>(null);
  const [createDrag, setCreateDrag] = useState<CreateDragState | null>(null);
  const [draggingTypeId, setDraggingTypeId] = useState<string | null>(null);
  const [dragOverTypeId, setDragOverTypeId] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const suppressColumnClickRef = useRef(false);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(ZOOM_KEY));
      if (saved >= 36 && saved <= 112) setHourHeight(saved);
    } catch {
      // Bỏ qua
    }
  }, []);

  const changeZoom = (delta: number) => {
    setHourHeight((prev) => {
      const next = Math.max(36, Math.min(112, prev + delta));
      try {
        window.localStorage.setItem(ZOOM_KEY, String(next));
      } catch {
        // Bỏ qua
      }
      return next;
    });
  };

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

  useEffect(() => {
    if (viewMode === 'month' || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop = 7 * hourHeight - 16;
  }, [viewMode, hourHeight]);

  const today = new Date();
  const todayStr = formatLocalDateStr(today);
  const colorOverrides = profile.event_type_colors;

  const allEventTypeIds = useMemo(
    () =>
      orderEventTypeIds(
        [...BUILTIN_EVENT_TYPES, ...customEventTypes.map((c) => c.id)],
        profile.event_type_order
      ),
    [customEventTypes, profile.event_type_order]
  );

  const handleDropEventType = (targetId: string) => {
    const sourceId = draggingTypeId;
    setDraggingTypeId(null);
    setDragOverTypeId(null);
    if (!sourceId || sourceId === targetId) return;
    const fromIdx = allEventTypeIds.indexOf(sourceId);
    const toIdx = allEventTypeIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const nextOrder = [...allEventTypeIds];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    setEventTypeOrder(nextOrder);
  };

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

  const expandedEvents = useMemo(() => {
    const rangeStart = new Date(
      visibleDays[0].getFullYear(),
      visibleDays[0].getMonth(),
      visibleDays[0].getDate() - 1,
      0,
      0,
      0
    );
    const last = visibleDays[visibleDays.length - 1];
    const rangeEnd = new Date(
      last.getFullYear(),
      last.getMonth(),
      last.getDate() + 1,
      23,
      59,
      59
    );
    return expandRecurringEventsForRange(events, rangeStart, rangeEnd);
  }, [events, visibleDays]);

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

  const openQuickAdd = (
    type: QuickAddType,
    startIso?: string,
    dateStr?: string,
    endIso?: string
  ) => {
    setQuickMenuOpen(false);
    if (type === 'water') {
      setWaterDefaultDate(dateStr || formatLocalDateStr(anchorDate));
      setWaterModalOpen(true);
      return;
    }
    setEditingEvent(null);
    setCreateEventType(type);
    setCreateStartIso(startIso);
    setCreateEndIso(endIso);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CalendarEvent) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    const master = ev.recurrence_master_id
      ? events.find((item) => item.id === ev.recurrence_master_id) ?? ev
      : ev;
    setEditingEvent(master);
    setCreateEndIso(undefined);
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
      note: '',
      is_ai_estimated: false,
    });
    pushToast(`+${ml} ml`, 'success');
  };

  const toggleEventTypeFilter = (type: string) => {
    setDisabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const getEventsForDay = (day: Date): CalendarEvent[] => {
    const dayStr = formatLocalDateStr(day);
    return expandedEvents
      .filter((ev) => {
        if (disabledTypes.has(ev.event_type)) return false;
        const startStr = formatLocalDateStr(new Date(ev.start_at));
        const endStr = formatLocalDateStr(new Date(ev.end_at));
        if (ev.all_day) {
          return startStr <= dayStr && dayStr <= endStr;
        }
        return startStr === dayStr || (ev.event_type === 'sleep' && endStr === dayStr);
      })
      .sort((a, b) => a.start_at.localeCompare(b.start_at));
  };

  const hasAnyAllDay = useMemo(
    () =>
      visibleDays.some((day) =>
        expandedEvents.some((ev) => {
          if (!ev.all_day || disabledTypes.has(ev.event_type)) return false;
          const dayStr = formatLocalDateStr(day);
          return (
            formatLocalDateStr(new Date(ev.start_at)) <= dayStr &&
            dayStr <= formatLocalDateStr(new Date(ev.end_at))
          );
        })
      ),
    [visibleDays, expandedEvents, disabledTypes]
  );

  // Kéo di chuyển / đổi thời lượng sự kiện có sẵn
  const beginDrag = (
    e: React.PointerEvent,
    ev: CalendarEvent,
    mode: 'move' | 'resize'
  ) => {
    if (e.button !== 0 || ev.recurrence_master_id) return;
    e.stopPropagation();
    const gridRect = gridContainerRef.current?.getBoundingClientRect();
    const colCount = viewMode === 'week' ? 7 : 1;
    const gutter = window.innerWidth < 640 ? 30 : 54;
    const dayColWidth = gridRect ? Math.max(40, (gridRect.width - gutter) / colCount) : 120;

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
      const deltaMinutes = (dy / hourHeight) * 60;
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
        suppressColumnClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);
        window.setTimeout(() => {
          suppressColumnClickRef.current = false;
        }, 200);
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
            `${dragState.event.title} → ${formatTimeHHMM(nextRange.start_at)}–${formatTimeHHMM(nextRange.end_at)}`,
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
  }, [dragState, viewMode, hourHeight, saveEvent, pushToast]);

  // Kéo chuột tạo nhanh sự kiện mới bám mốc 0p / 15p / 30p / 45p (như Google Calendar)
  const beginCreateOnColumn = (e: React.PointerEvent<HTMLDivElement>, day: Date) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rawMin = ((e.clientY - rect.top) / hourHeight) * 60;
    const snapped = Math.max(0, Math.min(1425, Math.floor(rawMin / 15) * 15));
    setCreateDrag({
      day,
      dayStr: formatLocalDateStr(day),
      pointerId: e.pointerId,
      startY: e.clientY,
      startRawMin: rawMin,
      anchorMin: snapped,
      currentMin: snapped + 15,
      active: false,
    });
  };

  useEffect(() => {
    if (!createDrag) return;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== createDrag.pointerId) return;
      const dy = e.clientY - createDrag.startY;
      const moved = createDrag.active || Math.abs(dy) > 6;
      const currentMin = createDrag.startRawMin + (dy / hourHeight) * 60;
      if (!moved) return;
      setCreateDrag((prev) => (prev ? { ...prev, active: true, currentMin } : null));
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== createDrag.pointerId) return;
      const range = computeDragCreateRange(
        createDrag.day,
        createDrag.anchorMin,
        createDrag.currentMin,
        createDrag.active
      );
      suppressColumnClickRef.current = true;
      window.setTimeout(() => {
        suppressColumnClickRef.current = false;
      }, 200);
      setCreateDrag(null);
      openQuickAdd('self_study', range.start_at, createDrag.dayStr, range.end_at);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  });

  const handleTouchTapColumn = (e: React.MouseEvent<HTMLDivElement>, day: Date) => {
    if (suppressColumnClickRef.current || e.target !== e.currentTarget || createDrag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rawMin = ((e.clientY - rect.top) / hourHeight) * 60;
    const range = computeDragCreateRange(day, rawMin, rawMin, false);
    openQuickAdd('self_study', range.start_at, formatLocalDateStr(day), range.end_at);
  };

  const headingLabel =
    viewMode === 'month'
      ? format(anchorDate, 'MMMM yyyy', { locale: vi })
      : viewMode === 'day'
        ? format(anchorDate, 'EEEE, dd/MM/yyyy', { locale: vi })
        : format(anchorDate, 'MMMM yyyy', { locale: vi });

  const renderEventStyle = (ev: CalendarEvent) => {
    const cfg = getEventTypeConfig(ev.event_type, customEventTypes, colorOverrides);
    if (ev.color) {
      return {
        style: {
          backgroundColor: ev.color,
          borderColor: ev.color,
          color: getContrastTextColor(ev.color),
        },
        className: '',
      };
    }
    if (cfg.hasCustomColor || cfg.isCustom) {
      return {
        style: {
          backgroundColor: `${cfg.hex}24`,
          borderColor: `${cfg.hex}66`,
          borderLeft: `3px solid ${cfg.hex}`,
        },
        className: 'text-[var(--text)]',
      };
    }
    return { style: undefined, className: cfg.cardClass };
  };

  const weekGridColsClass =
    viewMode === 'week'
      ? 'grid-cols-[30px_repeat(7,minmax(0,1fr))] sm:grid-cols-[54px_repeat(7,minmax(0,1fr))]'
      : 'grid-cols-[40px_1fr] sm:grid-cols-[54px_1fr]';

  return (
    <div className="mx-auto max-w-[1440px] px-2 py-2.5 sm:px-5 sm:py-4">
      {/* Thanh công cụ */}
      <div className="animate-fade-up mb-2.5 flex flex-col gap-2 sm:mb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="liquid-pill hidden h-9 w-9 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface)] xl:flex"
            aria-label="Ẩn/hiện lịch nhỏ"
          >
            <Menu className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={() => setAnchorDate(new Date())}
            className="liquid-pill rounded-full border bg-[var(--surface)] px-3 py-1 text-xs font-medium sm:px-4 sm:py-1.5"
          >
            Hôm nay
          </button>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface)]"
              aria-label="Trước"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="liquid-pill flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface)]"
              aria-label="Sau"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h1 className="text-base font-semibold capitalize tracking-tight sm:text-xl">
            {headingLabel}
          </h1>
          {viewMode === 'week' && (
            <span className="hidden rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)] sm:inline">
              {format(visibleDays[0], 'dd/MM')} – {format(visibleDays[6], 'dd/MM')}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {viewMode !== 'month' && (
            <div className="flex items-center gap-0.5 rounded-full border bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={() => changeZoom(-12)}
                disabled={hourHeight <= 36}
                title="Thu gọn chiều cao lịch"
                aria-label="Thu gọn chiều cao lịch"
                className="liquid-pill rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] disabled:opacity-35"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => changeZoom(12)}
                disabled={hourHeight >= 112}
                title="Phóng to chiều cao lịch"
                aria-label="Phóng to chiều cao lịch"
                className="liquid-pill rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] disabled:opacity-35"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="hidden items-center gap-1.5 rounded-full border bg-[var(--surface)] px-3 py-1.5 text-xs sm:flex">
            <Wallet className="h-3.5 w-3.5 text-amber-600" />
            <Link href="/finance" className="font-semibold hover:underline">
              {formatCurrencyVND(todayExpense)}
            </Link>
          </div>

          <div className="grid grid-cols-3 rounded-full border bg-[var(--surface)] p-0.5 text-xs">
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
                  'liquid-pill rounded-full px-3 py-1 font-medium sm:px-3.5',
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
        {/* Thanh bên trái lịch nhỏ */}
        {sidebarOpen && (
          <aside className="animate-fade-up hidden w-56 shrink-0 space-y-3 xl:block">
            <div className="relative">
              <LiquidAddButton
                onClick={() => setQuickMenuOpen((v) => !v)}
                ariaLabel="Thêm sự kiện"
                size="lg"
                active={quickMenuOpen}
              />

              {quickMenuOpen && (
                <div className="animate-pop-in liquid-glass-strong absolute left-0 top-15 z-40 grid w-64 grid-cols-2 gap-1 rounded-3xl p-2">
                  {QUICK_ADD_ITEMS.map((item) => {
                    const cfg =
                      item.type === 'water'
                        ? null
                        : getEventTypeConfig(item.type, customEventTypes, colorOverrides);
                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => openQuickAdd(item.type)}
                        className="liquid-pill flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--surface-muted)]"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.type === 'water' ? '#0ea5e9' : cfg?.hex }}
                        />
                        <span className="truncate font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-3xl border bg-[var(--surface)] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold capitalize">
                  {format(anchorDate, 'MMMM yyyy', { locale: vi })}
                </span>
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addMonths(d, -1))}
                    className="liquid-pill rounded-full p-1 hover:bg-[var(--surface-muted)]"
                    aria-label="Tháng trước"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnchorDate((d) => addMonths(d, 1))}
                    className="liquid-pill rounded-full p-1 hover:bg-[var(--surface-muted)]"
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

            {/* Bộ lọc + Kéo thả đổi thứ tự + Đổi màu mặc định (dán mã HEX) */}
            <div className="rounded-3xl border bg-[var(--surface)] p-3">
              <div className="mb-2 text-xs font-semibold">Lịch của tôi</div>
              <div className="space-y-1">
                {allEventTypeIds.map((typeId) => {
                  const cfg = getEventTypeConfig(typeId, customEventTypes, colorOverrides);
                  const checked = !disabledTypes.has(typeId);
                  const overridden = Boolean(colorOverrides?.[typeId]);
                  const isDragging = draggingTypeId === typeId;
                  const isDragOver = dragOverTypeId === typeId && draggingTypeId !== typeId;
                  return (
                    <div
                      key={typeId}
                      draggable
                      onDragStart={(e) => {
                        if ((e.target as HTMLElement).closest('[data-no-drag="true"]')) {
                          e.preventDefault();
                          return;
                        }
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', typeId);
                        setDraggingTypeId(typeId);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (draggingTypeId && draggingTypeId !== typeId) {
                          setDragOverTypeId(typeId);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDragOverTypeId((cur) => (cur === typeId ? null : cur));
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropEventType(typeId);
                      }}
                      onDragEnd={() => {
                        setDraggingTypeId(null);
                        setDragOverTypeId(null);
                      }}
                      className={cn(
                        'group flex items-center gap-1 rounded-xl px-1 py-1 text-xs transition hover:bg-[var(--surface-muted)]',
                        isDragging && 'opacity-45',
                        isDragOver && 'bg-[var(--accent-soft)]/50 ring-1 ring-[var(--accent)]'
                      )}
                    >
                      <span
                        title="Kéo để đổi thứ tự"
                        className="shrink-0 cursor-grab text-[var(--text-muted)]/45 transition group-hover:text-[var(--text-muted)] active:cursor-grabbing"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleEventTypeFilter(typeId)}
                          className="sr-only"
                        />
                        <span
                          style={{
                            backgroundColor: checked ? cfg.hex : 'transparent',
                            borderColor: cfg.hex,
                          }}
                          className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border-2 text-[9px] text-white transition"
                        >
                          {checked ? '✓' : ''}
                        </span>
                        <span
                          className={cn(
                            'truncate',
                            !checked && 'text-[var(--text-muted)] line-through'
                          )}
                        >
                          {cfg.label}
                        </span>
                      </label>

                      <EventTypeColorPopover
                        label={cfg.label}
                        value={cfg.hex}
                        hasOverride={overridden}
                        size="md"
                        onChange={(hex) => setEventTypeColor(typeId, hex)}
                        onReset={() => setEventTypeColor(typeId, null)}
                        onNotify={pushToast}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Khung lịch chính */}
        <div className="min-w-0 flex-1 space-y-2.5 sm:space-y-3">
          {/* Lọc rút gọn trên màn nhỏ (có thể đổi màu trực tiếp) */}
          <div className="flex flex-wrap gap-1 text-[10px] text-[var(--text-muted)] sm:gap-1.5 sm:text-[11px] xl:hidden">
            {allEventTypeIds.map((typeId) => {
              const cfg = getEventTypeConfig(typeId, customEventTypes, colorOverrides);
              const disabled = disabledTypes.has(typeId);
              return (
                <div
                  key={typeId}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border bg-[var(--surface)] px-2 py-0.5 transition',
                    disabled && 'opacity-40'
                  )}
                >
                  <EventTypeColorPopover
                    label={cfg.label}
                    value={cfg.hex}
                    hasOverride={Boolean(colorOverrides?.[typeId])}
                    size="sm"
                    onChange={(hex) => setEventTypeColor(typeId, hex)}
                    onReset={() => setEventTypeColor(typeId, null)}
                    onNotify={pushToast}
                  />
                  <button
                    type="button"
                    onClick={() => toggleEventTypeFilter(typeId)}
                    className={cn(disabled && 'line-through')}
                  >
                    {cfg.label}
                  </button>
                </div>
              );
            })}
          </div>

          {/* TUẦN hoặc NGÀY (vừa khít màn hình điện thoại, KHÔNG cần cuộn ngang) */}
          {(viewMode === 'week' || viewMode === 'day') && (
            <div className="animate-fade-up overflow-hidden rounded-2xl border bg-[var(--surface)] sm:rounded-3xl">
              <div className="w-full">
                {/* Hàng tiêu đề ngày */}
                <div className={cn('grid border-b', weekGridColsClass)}>
                  <div className="flex items-center justify-center border-r p-0.5 text-[8px] text-[var(--text-muted)] sm:p-2 sm:text-[10px]">
                    <span className="hidden sm:inline">GMT+7</span>
                  </div>
                  {visibleDays.map((day) => {
                    const dayStr = formatLocalDateStr(day);
                    const isToday = isSameDay(day, today);
                    const waterTotal = waterByDate.get(dayStr) ?? 0;
                    const waterPct = Math.min(
                      100,
                      Math.round((waterTotal / profile.daily_water_goal_ml) * 100)
                    );
                    const weekdayShort = format(day, 'EEEEEE', { locale: vi });
                    return (
                      <div
                        key={dayStr}
                        className={cn(
                          'min-w-0 border-r px-0.5 py-1.5 last:border-r-0 sm:px-2 sm:py-2.5',
                          isToday && 'bg-[var(--accent-soft)]/45'
                        )}
                      >
                        <div className="flex flex-col items-center">
                          <span
                            className={cn(
                              'text-[9px] font-medium uppercase tracking-tight sm:text-[10px]',
                              isToday ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                            )}
                          >
                            <span className="sm:hidden">{weekdayShort}</span>
                            <span className="hidden sm:inline">
                              {format(day, 'EEE', { locale: vi })}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold sm:h-8 sm:w-8 sm:text-sm',
                              isToday && 'bg-[var(--accent)] text-white shadow-sm'
                            )}
                          >
                            {format(day, 'd')}
                          </span>
                        </div>

                        {/* Thanh nước gọn */}
                        <div className="mt-1 space-y-0.5 sm:mt-1.5 sm:space-y-1">
                          <div className="hidden items-center justify-between text-[10px] sm:flex">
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
                                className="rounded border px-1 text-[9px] hover:bg-sky-500/15"
                              >
                                +250
                              </button>
                              <button
                                type="button"
                                onClick={() => openQuickAdd('water', undefined, dayStr)}
                                className="rounded border px-1 text-[9px] hover:bg-sky-500/15"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openQuickAdd('water', undefined, dayStr)}
                            title={`${waterTotal} ml`}
                            className="block h-1 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                          >
                            <div
                              className="h-full rounded-full bg-sky-500 transition-all duration-300"
                              style={{ width: `${waterPct}%` }}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Dải sự kiện Cả ngày */}
                {hasAnyAllDay && (
                  <div className={cn('grid border-b bg-[var(--surface-muted)]/30', weekGridColsClass)}>
                    <div className="flex items-center justify-center border-r px-0.5 py-1 text-[8px] text-[var(--text-muted)] sm:text-[10px]">
                      <span className="hidden sm:inline">Cả ngày</span>
                      <span className="sm:hidden">Ngày</span>
                    </div>
                    {visibleDays.map((day) => {
                      const allDayEvs = getEventsForDay(day).filter((ev) => ev.all_day);
                      return (
                        <div
                          key={formatLocalDateStr(day)}
                          className="min-w-0 space-y-0.5 border-r p-0.5 last:border-r-0 sm:p-1"
                        >
                          {allDayEvs.map((ev) => {
                            const { style, className } = renderEventStyle(ev);
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => openEditEvent(ev)}
                                style={style}
                                className={cn(
                                  'block w-full truncate rounded-md border px-1 py-0.5 text-left text-[9px] font-semibold sm:px-1.5 sm:text-[10px]',
                                  className
                                )}
                              >
                                {ev.title}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Lưới 24 giờ */}
                <div
                  ref={scrollContainerRef}
                  className="max-h-[68vh] overflow-y-auto"
                >
                  <div
                    ref={gridContainerRef}
                    className={cn('relative grid select-none', weekGridColsClass)}
                    style={{ height: HOURS.length * hourHeight }}
                  >
                    {/* Cột giờ */}
                    <div className="relative border-r">
                      {HOURS.map((hour) => (
                        <div
                          key={hour}
                          className="border-b pr-1 pt-0.5 text-right text-[9px] text-[var(--text-muted)] last:border-b-0 sm:pr-2 sm:text-[10px]"
                          style={{ height: hourHeight }}
                        >
                          {hour === 0 ? (
                            ''
                          ) : (
                            <>
                              <span className="sm:hidden">{hour}</span>
                              <span className="hidden sm:inline">
                                {String(hour).padStart(2, '0')}:00
                              </span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Các cột ngày */}
                    {visibleDays.map((day) => {
                      const dayStr = formatLocalDateStr(day);
                      const timedEvents = getEventsForDay(day).filter((ev) => !ev.all_day);
                      const isToday = isSameDay(day, today);
                      const showCreatePreview =
                        createDrag && createDrag.dayStr === dayStr;
                      const previewRangeCreate = showCreatePreview
                        ? computeDragCreateRange(
                            createDrag.day,
                            createDrag.anchorMin,
                            createDrag.currentMin,
                            createDrag.active
                          )
                        : null;

                      return (
                        <div
                          key={dayStr}
                          onPointerDown={(e) => beginCreateOnColumn(e, day)}
                          onClick={(e) => handleTouchTapColumn(e, day)}
                          className={cn(
                            'relative min-w-0 cursor-crosshair border-r last:border-r-0',
                            isToday && 'bg-[var(--accent-soft)]/12'
                          )}
                        >
                          {HOURS.map((hour) => (
                            <div
                              key={hour}
                              className="pointer-events-none border-b last:border-b-0"
                              style={{ height: hourHeight }}
                            />
                          ))}

                          {/* Xem trước vùng kéo chuột tạo nhanh sự kiện mới (0/15/30/45p) */}
                          {previewRangeCreate && (
                            <div
                              style={{
                                top:
                                  ((new Date(previewRangeCreate.start_at).getHours() * 60 +
                                    new Date(previewRangeCreate.start_at).getMinutes()) /
                                    60) *
                                  hourHeight,
                                height: Math.max(
                                  18,
                                  ((new Date(previewRangeCreate.end_at).getTime() -
                                    new Date(previewRangeCreate.start_at).getTime()) /
                                    3_600_000) *
                                    hourHeight
                                ),
                              }}
                              className="pointer-events-none absolute inset-x-0.5 z-30 overflow-hidden rounded-lg border-2 border-[var(--accent)] bg-[var(--accent)]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text)] shadow-md backdrop-blur-xs"
                            >
                              <div className="truncate">(Sự kiện mới)</div>
                              <div className="text-[9px] tabular-nums opacity-85">
                                {formatTimeHHMM(previewRangeCreate.start_at)}–
                                {formatTimeHHMM(previewRangeCreate.end_at)}
                              </div>
                            </div>
                          )}

                          {/* Vạch đỏ giờ hiện tại */}
                          {isToday && nowMinuteOfDay !== null && (
                            <div
                              className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                              style={{ top: (nowMinuteOfDay / 60) * hourHeight }}
                            >
                              <span className="-ml-1 h-2 w-2 rounded-full bg-rose-500 shadow-xs sm:-ml-1.5 sm:h-2.5 sm:w-2.5" />
                              <div className="h-[2px] flex-1 bg-rose-500" />
                            </div>
                          )}

                          {timedEvents.map((ev) => {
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
                              ? 0
                              : s.getHours() + s.getMinutes() / 60;
                            const endFloat =
                              ev.event_type === 'sleep' &&
                              formatLocalDateStr(new Date(ev.end_at)) !== dayStr &&
                              !isDraggingThis
                                ? 24
                                : e.getHours() + e.getMinutes() / 60;

                            const clampedStart = Math.max(0, Math.min(23.75, startFloat));
                            const clampedEnd = Math.max(clampedStart + 0.35, Math.min(24, endFloat));

                            const top = clampedStart * hourHeight;
                            const height = Math.max(20, (clampedEnd - clampedStart) * hourHeight);
                            const translateX =
                              isDraggingThis && dragState.mode === 'move' && viewMode === 'week'
                                ? dragState.deltaDays * dragState.dayColWidth
                                : 0;
                            const notePreview = ev.journal_note
                              ? stripNoteFormatting(ev.journal_note)
                              : '';
                            const { style: evStyle, className: evColorClass } = renderEventStyle(ev);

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
                                  ...evStyle,
                                }}
                                className={cn(
                                  'group absolute inset-x-[1px] z-10 overflow-hidden rounded-lg border px-1 py-0.5 text-left transition-shadow sm:inset-x-1 sm:rounded-xl sm:px-2 sm:py-1',
                                  ev.recurrence_master_id
                                    ? 'cursor-pointer'
                                    : 'cursor-grab active:cursor-grabbing',
                                  evColorClass,
                                  isDraggingThis
                                    ? 'z-30 scale-[1.02] opacity-95 shadow-xl ring-2 ring-[var(--accent)]/50'
                                    : 'hover:shadow-md hover:brightness-[0.98]'
                                )}
                              >
                                <div className="flex items-center gap-0.5 text-[9px] font-semibold leading-tight sm:gap-1 sm:text-[11px]">
                                  {ev.icon && (
                                    <span className="hidden shrink-0 opacity-90 sm:inline">
                                      {renderAppIcon(ev.icon, 'h-3 w-3')}
                                    </span>
                                  )}
                                  <span className="truncate">{ev.title}</span>
                                  <div className="ml-auto hidden shrink-0 items-center gap-0.5 opacity-75 sm:flex">
                                    {ev.recurrence && ev.recurrence.frequency !== 'none' && (
                                      <Repeat className="h-2.5 w-2.5" />
                                    )}
                                    {ev.reminders && ev.reminders.length > 0 && (
                                      <Bell className="h-2.5 w-2.5" />
                                    )}
                                  </div>
                                </div>
                                {height >= 36 && (
                                  <div className="mt-0.5 hidden items-center justify-between gap-1 truncate text-[10px] opacity-85 sm:flex">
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
                                {height >= 50 && ev.location && (
                                  <div className="mt-0.5 hidden items-center gap-0.5 truncate text-[10px] opacity-80 sm:flex">
                                    <MapPin className="h-2.5 w-2.5 shrink-0" />
                                    <span className="truncate">{ev.location}</span>
                                  </div>
                                )}
                                {height >= 72 && ev.meal && (
                                  <div className="mt-0.5 hidden truncate text-[10px] opacity-80 sm:block">
                                    {ev.meal.calories_kcal} kcal
                                  </div>
                                )}
                                {height >= 72 && !ev.meal && notePreview && (
                                  <div className="mt-0.5 hidden truncate text-[10px] opacity-75 sm:block">
                                    {notePreview}
                                  </div>
                                )}

                                {!ev.recurrence_master_id && (
                                  <div
                                    onPointerDown={(event) => beginDrag(event, ev, 'resize')}
                                    onClick={(event) => event.stopPropagation()}
                                    className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize touch-none opacity-0 transition group-hover:opacity-100"
                                  >
                                    <div className="mx-auto mt-0.5 h-1 w-6 rounded-full bg-current opacity-40 sm:w-8" />
                                  </div>
                                )}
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
          )}

          {/* THÁNG */}
          {viewMode === 'month' && (
            <div className="animate-fade-up overflow-hidden rounded-2xl border bg-[var(--surface)] sm:rounded-3xl">
              <div className="grid grid-cols-7 border-b bg-[var(--surface-muted)]/60 text-center text-[10px] font-medium text-[var(--text-muted)] sm:text-[11px]">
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
                        'min-h-[82px] cursor-pointer border-b border-r p-1 transition hover:bg-[var(--surface-muted)]/50 sm:min-h-[96px] sm:p-1.5',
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
                          <span className="hidden text-[9px] text-sky-600 dark:text-sky-300 sm:inline">
                            {waterTotal >= 1000
                              ? `${(waterTotal / 1000).toFixed(1)}L`
                              : `${waterTotal}ml`}
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const { style, className } = renderEventStyle(ev);
                          return (
                            <div
                              key={ev.id}
                              style={style}
                              className={cn(
                                'flex items-center gap-0.5 truncate rounded-md border px-1 py-0.5 text-[9px] sm:text-[10px]',
                                className
                              )}
                            >
                              {ev.icon && (
                                <span className="hidden shrink-0 sm:inline">
                                  {renderAppIcon(ev.icon, 'h-2.5 w-2.5')}
                                </span>
                              )}
                              <span className="truncate">{ev.title}</span>
                            </div>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <div className="text-[9px] text-[var(--text-muted)]">
                            +{dayEvents.length - 3}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Thẻ tóm tắt nhanh */}
          <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Link
              href="/nutrition"
              className="liquid-pill flex items-center justify-between rounded-2xl border bg-[var(--surface)] px-4 py-3 text-xs"
            >
              <div>
                <div className="text-[var(--text-muted)]">Nước uống</div>
                <div className="mt-0.5 text-base font-semibold">
                  {(waterByDate.get(todayStr) ?? 0).toLocaleString('vi-VN')} /{' '}
                  {profile.daily_water_goal_ml.toLocaleString('vi-VN')} ml
                </div>
              </div>
              <Droplets className="h-5 w-5 text-sky-500" />
            </Link>
            <Link
              href="/sleep"
              className="liquid-pill flex items-center justify-between rounded-2xl border bg-[var(--surface)] px-4 py-3 text-xs"
            >
              <div>
                <div className="text-[var(--text-muted)]">Giấc ngủ</div>
                <div className="mt-0.5 text-sm font-semibold">Bảng theo dõi</div>
              </div>
              <Moon className="h-5 w-5 text-indigo-500" />
            </Link>
            <Link
              href="/habits"
              className="liquid-pill flex items-center justify-between rounded-2xl border bg-[var(--surface)] px-4 py-3 text-xs"
            >
              <div>
                <div className="text-[var(--text-muted)]">Thói quen</div>
                <div className="mt-0.5 text-sm font-semibold">Habit Tracker</div>
              </div>
              <Sparkles className="h-5 w-5 text-emerald-600" />
            </Link>
          </div>
        </div>
      </div>

      {/* Nút + nổi cho màn hình nhỏ hơn xl */}
      <div className="fixed bottom-24 right-4 z-40 xl:hidden">
        {quickMenuOpen && (
          <div className="animate-pop-in liquid-glass-strong mb-2.5 grid w-64 grid-cols-2 gap-1 rounded-3xl p-2">
            {QUICK_ADD_ITEMS.map((item) => {
              const cfg =
                item.type === 'water'
                  ? null
                  : getEventTypeConfig(item.type, customEventTypes, colorOverrides);
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => openQuickAdd(item.type)}
                  className="liquid-pill flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--surface-muted)]"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.type === 'water' ? '#0ea5e9' : cfg?.hex }}
                  />
                  <span className="truncate font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
        <LiquidAddButton
          onClick={() => setQuickMenuOpen((v) => !v)}
          ariaLabel="Thêm sự kiện"
          size="lg"
          active={quickMenuOpen}
        />
      </div>

      <EventModal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        editingEvent={editingEvent}
        initialType={createEventType}
        initialStartIso={createStartIso}
        initialEndIso={createEndIso}
      />

      <WaterModal
        open={waterModalOpen}
        onClose={() => setWaterModalOpen(false)}
        defaultDate={waterDefaultDate}
      />
    </div>
  );
}
