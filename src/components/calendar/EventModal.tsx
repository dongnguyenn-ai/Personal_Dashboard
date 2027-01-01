'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Camera,
  Check,
  ExternalLink,
  Leaf,
  Loader2,
  MapPin,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { RichNoteEditor } from '@/components/ui/RichNoteEditor';
import { EventTimePicker } from '@/components/calendar/EventTimePicker';
import { useAppData } from '@/components/providers/AppDataProvider';
import { GOOGLE_EVENT_COLORS, IconPicker } from '@/lib/icons';
import { REMINDER_PRESETS, formatReminderOffset } from '@/lib/domain/calendar-drag';
import { RECURRENCE_LABELS } from '@/lib/domain/calendar-recurrence';
import type {
  CalendarEvent,
  EventType,
  MealSlot,
  RecurrenceFrequency,
  SleepQuality,
  WorkoutIntensity,
} from '@/types/database';
import {
  BUILTIN_EVENT_TYPES,
  WORKOUT_SPORT_PRESETS,
  compressImageToDataUrl,
  fromLocalDateTimeInputValue,
  getEventTypeConfig,
  isSafeHttpUrl,
  toLocalDateTimeInputValue,
} from '@/lib/utils';
import {
  SLEEP_QUALITY_META,
  classifySleepQuality,
  computeWakeDate,
  getSleepDurationHours,
} from '@/lib/domain/sleep-classifier';

interface EventModalProps {
  open: boolean;
  onClose: () => void;
  editingEvent?: CalendarEvent | null;
  initialType?: EventType;
  initialStartIso?: string;
  initialEndIso?: string;
}

const WEEKDAY_CHIPS: Array<{ day: number; label: string }> = [
  { day: 1, label: '2' },
  { day: 2, label: '3' },
  { day: 3, label: '4' },
  { day: 4, label: '5' },
  { day: 5, label: '6' },
  { day: 6, label: '7' },
  { day: 0, label: 'CN' },
];

function splitLocalDateTime(iso: string): { date: string; time: string } {
  const dt = toLocalDateTimeInputValue(iso);
  return { date: dt.slice(0, 10), time: dt.slice(11, 16) };
}

function combineDateTimeIso(date: string, time: string): string {
  return fromLocalDateTimeInputValue(`${date}T${time || '00:00'}`);
}

const MEAL_SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: 'Bữa sáng',
  lunch: 'Bữa trưa',
  dinner: 'Bữa tối',
  snack: 'Bữa phụ',
};

export function EventModal({
  open,
  onClose,
  editingEvent,
  initialType = 'self_study',
  initialStartIso,
  initialEndIso,
}: EventModalProps) {
  const {
    profile,
    courses,
    tasks,
    pomodoroSessions,
    customEventTypes,
    addCustomEventType,
    deleteCustomEventType,
    saveEvent,
    deleteEvent,
    toggleTaskDone,
    pushToast,
  } = useAppData();

  const [eventType, setEventType] = useState<EventType>(initialType);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('10:00');
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFrequency>('none');
  const [recurrenceInterval, setRecurrenceInterval] = useState(1);
  const [recurrenceUnit, setRecurrenceUnit] = useState<'day' | 'week' | 'month' | 'year'>('week');
  const [recurrenceWeekdays, setRecurrenceWeekdays] = useState<number[]>([]);
  const [recurrenceEndMode, setRecurrenceEndMode] = useState<'never' | 'until' | 'count'>('never');
  const [recurrenceUntil, setRecurrenceUntil] = useState('');
  const [recurrenceCount, setRecurrenceCount] = useState(10);
  const [journalNote, setJournalNote] = useState('');
  const [costAmount, setCostAmount] = useState(0);
  const [courseId, setCourseId] = useState('');
  const [linkedTaskIds, setLinkedTaskIds] = useState<string[]>([]);
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [reminders, setReminders] = useState<number[]>([]);
  const [customReminderVal, setCustomReminderVal] = useState(15);
  const [customReminderUnit, setCustomReminderUnit] = useState<1 | 60 | 1440 | 10080>(1);

  // Tạo nhanh loại sự kiện tùy chỉnh
  const [showNewTypeForm, setShowNewTypeForm] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeColor, setNewTypeColor] = useState('#6366f1');

  // Bữa ăn
  const [mealSlot, setMealSlot] = useState<MealSlot>('lunch');
  const [dishName, setDishName] = useState('');
  const [mealImage, setMealImage] = useState<string | undefined>(undefined);
  const [calories, setCalories] = useState(0);
  const [carbs, setCarbs] = useState(0);
  const [protein, setProtein] = useState(0);
  const [fat, setFat] = useState(0);
  const [sugar, setSugar] = useState(0);
  const [mealAiNote, setMealAiNote] = useState('');
  const [mealAiEstimated, setMealAiEstimated] = useState(false);

  // Tập thể dục
  const [sportName, setSportName] = useState('Chạy bộ');
  const [workoutImage, setWorkoutImage] = useState<string | undefined>(undefined);
  const [workoutExternalUrl, setWorkoutExternalUrl] = useState('');
  const [caloriesBurned, setCaloriesBurned] = useState(0);
  const [intensity, setIntensity] = useState<WorkoutIntensity>('medium');

  // Giấc ngủ
  const [sleepQuality, setSleepQuality] = useState<SleepQuality>('on_time_enough');
  const [sleepManualOverride, setSleepManualOverride] = useState(false);

  const [loadingAi, setLoadingAi] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShowNewTypeForm(false);

    if (editingEvent) {
      const s = splitLocalDateTime(editingEvent.start_at);
      const e = splitLocalDateTime(editingEvent.end_at);
      setEventType(editingEvent.event_type);
      setTitle(editingEvent.title);
      setLocation(editingEvent.location ?? '');
      setAllDay(Boolean(editingEvent.all_day));
      setStartDate(s.date);
      setStartTime(s.time);
      setEndDate(e.date);
      setEndTime(e.time);
      setRecurrenceFreq(editingEvent.recurrence?.frequency ?? 'none');
      setRecurrenceInterval(editingEvent.recurrence?.interval ?? 1);
      setRecurrenceUnit(
        editingEvent.recurrence?.unit ??
          (editingEvent.recurrence?.frequency === 'daily'
            ? 'day'
            : editingEvent.recurrence?.frequency === 'monthly'
              ? 'month'
              : editingEvent.recurrence?.frequency === 'yearly'
                ? 'year'
                : 'week')
      );
      setRecurrenceWeekdays(editingEvent.recurrence?.weekdays ?? []);
      setRecurrenceEndMode(
        editingEvent.recurrence?.endMode ??
          (editingEvent.recurrence?.until
            ? 'until'
            : editingEvent.recurrence?.count
              ? 'count'
              : 'never')
      );
      setRecurrenceUntil(editingEvent.recurrence?.until ?? '');
      setRecurrenceCount(editingEvent.recurrence?.count ?? 10);
      setJournalNote(editingEvent.journal_note);
      setCostAmount(editingEvent.cost_amount || 0);
      setCourseId(editingEvent.course_id || '');
      setLinkedTaskIds(editingEvent.linked_task_ids || []);
      setIcon(editingEvent.icon ?? null);
      setColor(editingEvent.color ?? null);
      setReminders(Array.isArray(editingEvent.reminders) ? [...editingEvent.reminders] : []);

      if (editingEvent.meal) {
        setMealSlot(editingEvent.meal.meal_slot);
        setDishName(editingEvent.meal.dish_name);
        setMealImage(editingEvent.meal.image_data_url);
        setCalories(editingEvent.meal.calories_kcal);
        setCarbs(editingEvent.meal.carbs_g);
        setProtein(editingEvent.meal.protein_g);
        setFat(editingEvent.meal.fat_g);
        setSugar(editingEvent.meal.sugar_g);
        setMealAiNote(editingEvent.meal.ai_confidence_note || '');
        setMealAiEstimated(editingEvent.meal.ai_estimated);
      } else {
        setMealImage(undefined);
        setDishName('');
        setCalories(0);
        setCarbs(0);
        setProtein(0);
        setFat(0);
        setSugar(0);
        setMealAiNote('');
        setMealAiEstimated(false);
      }

      if (editingEvent.workout) {
        setSportName(editingEvent.workout.sport_name);
        setWorkoutImage(editingEvent.workout.image_data_url);
        setWorkoutExternalUrl(editingEvent.workout.external_url || '');
        setCaloriesBurned(editingEvent.workout.calories_burned);
        setIntensity(editingEvent.workout.intensity);
      } else {
        setWorkoutImage(undefined);
        setWorkoutExternalUrl('');
        setCaloriesBurned(0);
        setIntensity('medium');
      }

      if (editingEvent.sleep) {
        setSleepQuality(editingEvent.sleep.quality_label);
        setSleepManualOverride(true);
      } else {
        setSleepManualOverride(false);
      }
      return;
    }

    const baseStart = initialStartIso ? new Date(initialStartIso) : new Date();
    if (!initialStartIso) {
      baseStart.setMinutes(Math.ceil(baseStart.getMinutes() / 15) * 15, 0, 0);
    }
    const cfg = getEventTypeConfig(initialType, customEventTypes, profile.event_type_colors);
    const baseEnd = initialEndIso
      ? new Date(initialEndIso)
      : new Date(baseStart.getTime() + cfg.defaultMinutes * 60_000);
    const s = splitLocalDateTime(baseStart.toISOString());
    const e = splitLocalDateTime(baseEnd.toISOString());

    setEventType(initialType);
    setTitle(initialType === 'meditation' ? 'Tập thiền' : initialType === 'sleep' ? 'Giấc ngủ' : '');
    setLocation('');
    setAllDay(false);
    setStartDate(s.date);
    setStartTime(s.time);
    setEndDate(e.date);
    setEndTime(e.time);
    setRecurrenceFreq('none');
    setRecurrenceInterval(1);
    setRecurrenceUnit('week');
    setRecurrenceWeekdays([baseStart.getDay()]);
    setRecurrenceEndMode('never');
    setRecurrenceUntil('');
    setRecurrenceCount(10);
    setJournalNote('');
    setCostAmount(0);
    setCourseId('');
    setLinkedTaskIds([]);
    setIcon(null);
    setColor(null);
    setReminders([]);
    setCustomReminderVal(15);
    setCustomReminderUnit(1);
    setMealSlot('lunch');
    setDishName('');
    setMealImage(undefined);
    setCalories(0);
    setCarbs(0);
    setProtein(0);
    setFat(0);
    setSugar(0);
    setMealAiNote('');
    setMealAiEstimated(false);
    setSportName('Chạy bộ');
    setWorkoutImage(undefined);
    setWorkoutExternalUrl('');
    setCaloriesBurned(0);
    setIntensity('medium');
    setSleepManualOverride(false);
  }, [open, editingEvent, initialType, initialStartIso, initialEndIso, customEventTypes, profile.event_type_colors]);

  const activeTypeConfig = useMemo(
    () => getEventTypeConfig(eventType, customEventTypes, profile.event_type_colors),
    [eventType, customEventTypes, profile.event_type_colors]
  );

  const handleSelectType = (nextType: EventType) => {
    setEventType(nextType);
    if (!editingEvent && !initialEndIso && startDate && startTime) {
      const start = new Date(`${startDate}T${startTime}`);
      const mins = getEventTypeConfig(nextType, customEventTypes, profile.event_type_colors).defaultMinutes;
      const end = new Date(start.getTime() + mins * 60_000);
      const e = splitLocalDateTime(end.toISOString());
      setEndDate(e.date);
      setEndTime(e.time);
    }
  };

  const applyDurationFromStart = (minutes: number) => {
    if (!startDate || !startTime) return;
    const start = new Date(`${startDate}T${startTime}`);
    const end = new Date(start.getTime() + minutes * 60_000);
    const e = splitLocalDateTime(end.toISOString());
    setEndDate(e.date);
    setEndTime(e.time);
  };

  const toggleRecurrenceWeekday = (day: number) => {
    setRecurrenceWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleCreateCustomType = () => {
    if (!newTypeName.trim()) return;
    const created = addCustomEventType({
      label: newTypeName.trim(),
      color: newTypeColor,
      defaultMinutes: 60,
      hasCost: true,
    });
    setEventType(created.id);
    setNewTypeName('');
    setShowNewTypeForm(false);
    pushToast(`Đã thêm loại "${created.label}".`, 'success');
  };

  useEffect(() => {
    if (eventType !== 'sleep' || sleepManualOverride || allDay || !startDate || !endDate) return;
    const startIso = combineDateTimeIso(startDate, startTime);
    const endIso = combineDateTimeIso(endDate, endTime);
    setSleepQuality(
      classifySleepQuality(
        startIso,
        endIso,
        profile.target_bedtime,
        profile.target_sleep_hours
      )
    );
  }, [
    eventType,
    allDay,
    startDate,
    startTime,
    endDate,
    endTime,
    sleepManualOverride,
    profile.target_bedtime,
    profile.target_sleep_hours,
  ]);

  const attachedPomodoros = useMemo(() => {
    if (!editingEvent) return [];
    return pomodoroSessions.filter((p) => p.event_id === editingEvent.id);
  }, [editingEvent, pomodoroSessions]);

  const handleUploadMealImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setMealImage(dataUrl);
    } catch {
      pushToast('Không thể đọc ảnh bữa ăn.', 'error');
    }
  };

  const handleAnalyzeMealAi = async () => {
    if (!mealImage && !dishName.trim()) {
      pushToast('Hãy tải ảnh bữa ăn hoặc nhập tên món trước.', 'error');
      return;
    }
    setLoadingAi(true);
    try {
      const res = await fetch('/api/ai/analyze-meal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: mealImage,
          description: dishName.trim() || title.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể phân tích bữa ăn lúc này.', 'error');
        return;
      }
      setDishName(data.dish_name || dishName);
      if (!title.trim() && data.dish_name) setTitle(data.dish_name);
      setCalories(Number(data.calories_kcal) || 0);
      setCarbs(Number(data.carbs_g) || 0);
      setProtein(Number(data.protein_g) || 0);
      setFat(Number(data.fat_g) || 0);
      setSugar(Number(data.sugar_g) || 0);
      setMealAiNote(data.confidence_note || '');
      setMealAiEstimated(true);
      pushToast('Đã phân tích dinh dưỡng bằng AI.', 'success');
    } catch {
      pushToast('Lỗi kết nối tới tuyến AI.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleUploadWorkoutImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setWorkoutImage(dataUrl);
    } catch {
      pushToast('Không thể đọc ảnh buổi tập.', 'error');
    }
  };

  const handleAnalyzeWorkoutAi = async () => {
    if (!workoutImage) {
      pushToast('Hãy chọn ảnh chụp màn hình buổi tập trước.', 'error');
      return;
    }
    setLoadingAi(true);
    try {
      const res = await fetch('/api/ai/analyze-workout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: workoutImage }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể đọc ảnh buổi tập lúc này.', 'error');
        return;
      }
      if (data.sport_name) setSportName(data.sport_name);
      if (data.calories_burned) setCaloriesBurned(Number(data.calories_burned) || 0);
      if (data.intensity === 'low' || data.intensity === 'medium' || data.intensity === 'high') {
        setIntensity(data.intensity);
      }
      if (data.note) {
        setJournalNote((prev) => (prev ? `${prev}\n${data.note}` : data.note));
      }
      pushToast('Đã đọc chỉ số buổi tập từ ảnh!', 'success');
    } catch {
      pushToast('Lỗi kết nối tới tuyến AI.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const toggleLinkedTask = (taskId: string) => {
    setLinkedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const addReminder = (minutes: number) => {
    const clean = Math.max(0, Math.round(minutes));
    setReminders((prev) =>
      prev.includes(clean) ? prev : [...prev, clean].sort((a, b) => a - b)
    );
  };

  const removeReminder = (minutes: number) => {
    setReminders((prev) => prev.filter((m) => m !== minutes));
  };

  const handleAddCustomReminder = () => {
    if (!Number.isFinite(customReminderVal) || customReminderVal <= 0) return;
    addReminder(customReminderVal * customReminderUnit);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate || !endDate) return;
    const startIso = allDay
      ? combineDateTimeIso(startDate, '00:00')
      : combineDateTimeIso(startDate, startTime);
    const endIso = allDay
      ? combineDateTimeIso(endDate, '23:59')
      : combineDateTimeIso(endDate, endTime);
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      pushToast('Thời điểm kết thúc phải lớn hơn thời điểm bắt đầu.', 'error');
      return;
    }

    const fallbackTitle =
      eventType === 'meal'
        ? dishName.trim() || MEAL_SLOT_LABELS[mealSlot]
        : eventType === 'workout'
          ? sportName.trim() || 'Tập thể dục'
          : activeTypeConfig.label;

    const finalCost = activeTypeConfig.hasCost ? Math.max(0, costAmount) : 0;

    const showDeepRecurrence = recurrenceFreq === 'custom';
    const effectiveUnit =
      showDeepRecurrence
        ? recurrenceUnit
        : recurrenceFreq === 'daily'
          ? 'day'
          : recurrenceFreq === 'weekly'
            ? 'week'
            : recurrenceFreq === 'monthly'
              ? 'month'
              : 'year';

    saveEvent({
      id: editingEvent?.id,
      title: title.trim() || fallbackTitle,
      event_type: eventType,
      all_day: allDay,
      start_at: startIso,
      end_at: endIso,
      location: location.trim() || undefined,
      recurrence:
        recurrenceFreq === 'none'
          ? null
          : {
              frequency: recurrenceFreq,
              interval: Math.max(1, Math.round(recurrenceInterval) || 1),
              unit: effectiveUnit,
              weekdays:
                effectiveUnit === 'week' && recurrenceWeekdays.length > 0
                  ? recurrenceWeekdays
                  : undefined,
              endMode: recurrenceEndMode,
              until: recurrenceEndMode === 'until' && recurrenceUntil ? recurrenceUntil : null,
              count:
                recurrenceEndMode === 'count'
                  ? Math.max(1, Math.round(recurrenceCount) || 1)
                  : null,
            },
      journal_note: journalNote.trim(),
      cost_amount: finalCost,
      icon,
      color,
      reminders,
      course_id: courseId || null,
      linked_task_ids: eventType === 'self_study' ? linkedTaskIds : undefined,
      meal:
        eventType === 'meal'
          ? {
              meal_slot: mealSlot,
              dish_name: dishName.trim() || fallbackTitle,
              image_data_url: mealImage,
              calories_kcal: Math.max(0, Number(calories) || 0),
              carbs_g: Math.max(0, Number(carbs) || 0),
              protein_g: Math.max(0, Number(protein) || 0),
              fat_g: Math.max(0, Number(fat) || 0),
              sugar_g: Math.max(0, Number(sugar) || 0),
              ai_confidence_note: mealAiNote,
              ai_estimated: mealAiEstimated,
              user_reviewed: true,
            }
          : undefined,
      workout:
        eventType === 'workout'
          ? {
              sport_name: sportName.trim() || 'Tập thể dục',
              image_data_url: workoutImage,
              external_url: workoutExternalUrl.trim(),
              calories_burned: Math.max(0, Number(caloriesBurned) || 0),
              intensity,
              source_app: editingEvent?.workout?.source_app || 'manual',
            }
          : undefined,
      sleep:
        eventType === 'sleep'
          ? {
              wake_date: computeWakeDate(endIso),
              quality_label: sleepQuality,
            }
          : undefined,
    });

    pushToast(
      `${editingEvent ? 'Đã cập nhật' : 'Đã thêm'} "${title.trim() || fallbackTitle}".`,
      'success'
    );
    onClose();
  };

  const handleDelete = () => {
    if (!editingEvent) return;
    deleteEvent(editingEvent.id);
    pushToast('Đã xóa sự kiện.', 'info');
    onClose();
  };

  const sleepHours =
    eventType === 'sleep' && !allDay && startDate && endDate
      ? getSleepDurationHours(
          combineDateTimeIso(startDate, startTime),
          combineDateTimeIso(endDate, endTime)
        )
      : 0;

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Tiêu đề sự kiện lớn ở ngay đầu (placeholder tự biến mất khi nhập) */}
        <input
          type="text"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tiêu đề sự kiện"
          aria-label="Tiêu đề sự kiện"
          className="w-full border-b-2 border-[var(--border)] bg-transparent pb-2 pr-8 text-2xl font-semibold tracking-tight outline-none transition placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent)]"
        />

        {/* Chọn loại sự kiện (10 loại có sẵn + tự tạo thêm) */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {BUILTIN_EVENT_TYPES.map((type) => {
              const cfg = getEventTypeConfig(type);
              const active = eventType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleSelectType(type)}
                  className={`liquid-pill inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                    active
                      ? `${cfg.cardClass} font-semibold shadow-xs`
                      : 'bg-[var(--surface-muted)]/50 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                  {cfg.label}
                </button>
              );
            })}

            {customEventTypes.map((ct) => {
              const active = eventType === ct.id;
              return (
                <span key={ct.id} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => handleSelectType(ct.id)}
                    style={
                      active
                        ? { borderColor: ct.color, backgroundColor: `${ct.color}22`, color: ct.color }
                        : undefined
                    }
                    className={`liquid-pill inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                      active
                        ? 'font-semibold shadow-xs'
                        : 'bg-[var(--surface-muted)]/50 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: ct.color }}
                    />
                    {ct.label}
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCustomEventType(ct.id);
                        if (eventType === ct.id) setEventType('personal');
                      }}
                      className="ml-0.5 opacity-60 hover:text-rose-600 hover:opacity-100"
                      title="Xóa loại này"
                    >
                      <X className="h-3 w-3" />
                    </span>
                  </button>
                </span>
              );
            })}

            <button
              type="button"
              onClick={() => setShowNewTypeForm((v) => !v)}
              className="liquid-pill inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Plus className="h-3 w-3" /> Tạo loại
            </button>
          </div>

          {showNewTypeForm && (
            <div className="animate-pop-in flex flex-wrap items-center gap-2 rounded-2xl border bg-[var(--surface-muted)]/50 p-2.5">
              <input
                type="text"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                placeholder="Tên loại mới (vd: Gia đình, Đọc sách...)"
                className="min-w-[160px] flex-1 rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
              />
              <input
                type="color"
                value={newTypeColor}
                onChange={(e) => setNewTypeColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded-lg border bg-transparent"
              />
              <button
                type="button"
                onClick={handleCreateCustomType}
                className="liquid-pill rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white"
              >
                Lưu
              </button>
            </div>
          )}
        </div>

        {/* Khoảng thời gian + Cả ngày */}
        <div className="space-y-3 rounded-2xl border bg-[var(--surface-muted)]/30 p-3">
          <div className="flex items-center justify-between">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--accent)]"
              />
              Cả ngày
            </label>
          </div>

          {allDay ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Từ ngày</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                  className="w-full rounded-xl border bg-[var(--surface)] px-3 py-2 text-xs font-medium outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Đến ngày</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-xl border bg-[var(--surface)] px-3 py-2 text-xs font-medium outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <EventTimePicker
                label="Bắt đầu"
                dateValue={startDate}
                timeValue={startTime}
                onDateChange={setStartDate}
                onTimeChange={setStartTime}
              />
              <EventTimePicker
                label="Kết thúc"
                dateValue={endDate}
                timeValue={endTime}
                onDateChange={setEndDate}
                onTimeChange={setEndTime}
                quickDurationMinutes={[
                  { label: '+30p', onClick: () => applyDurationFromStart(30) },
                  { label: '+1h', onClick: () => applyDurationFromStart(60) },
                  { label: '+2h', onClick: () => applyDurationFromStart(120) },
                ]}
              />
            </div>
          )}
        </div>

        {/* Lặp lại (kèm tùy chỉnh sâu) & Vị trí */}
        <div className="space-y-2.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-xl border bg-[var(--surface-muted)]/35 px-3 py-1.5">
              <Repeat className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <select
                value={recurrenceFreq}
                onChange={(e) => {
                  const next = e.target.value as RecurrenceFrequency;
                  setRecurrenceFreq(next);
                  if (next === 'weekly') {
                    setRecurrenceUnit('week');
                    if (recurrenceWeekdays.length === 0 && startDate) {
                      setRecurrenceWeekdays([new Date(`${startDate}T00:00:00`).getDay()]);
                    }
                  } else if (next === 'daily') setRecurrenceUnit('day');
                  else if (next === 'monthly') setRecurrenceUnit('month');
                  else if (next === 'yearly') setRecurrenceUnit('year');
                }}
                className="flex-1 bg-transparent py-0.5 text-xs outline-none"
                aria-label="Lặp lại"
              >
                {(Object.keys(RECURRENCE_LABELS) as RecurrenceFrequency[]).map((f) => (
                  <option key={f} value={f} className="bg-[var(--bg)] text-[var(--text)]">
                    {RECURRENCE_LABELS[f]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 rounded-xl border bg-[var(--surface-muted)]/35 px-3 py-1.5">
              <MapPin className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Thêm vị trí"
                className="flex-1 bg-transparent py-0.5 text-sm outline-none"
              />
            </div>
          </div>

          {recurrenceFreq !== 'none' && (
            <div className="animate-pop-in space-y-3 rounded-2xl border bg-[var(--surface-muted)]/35 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--text-muted)]">Lặp mỗi</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={recurrenceInterval}
                  onChange={(e) => setRecurrenceInterval(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 rounded-xl border bg-[var(--surface)] px-2 py-1 text-center font-semibold outline-none"
                />
                {recurrenceFreq === 'custom' ? (
                  <select
                    value={recurrenceUnit}
                    onChange={(e) =>
                      setRecurrenceUnit(e.target.value as 'day' | 'week' | 'month' | 'year')
                    }
                    className="rounded-xl border bg-[var(--surface)] px-2.5 py-1 outline-none"
                  >
                    <option value="day">ngày</option>
                    <option value="week">tuần</option>
                    <option value="month">tháng</option>
                    <option value="year">năm</option>
                  </select>
                ) : (
                  <span className="font-medium">
                    {recurrenceFreq === 'daily'
                      ? 'ngày'
                      : recurrenceFreq === 'weekly'
                        ? 'tuần'
                        : recurrenceFreq === 'monthly'
                          ? 'tháng'
                          : 'năm'}
                  </span>
                )}
              </div>

              {(recurrenceFreq === 'weekly' ||
                (recurrenceFreq === 'custom' && recurrenceUnit === 'week')) && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Vào các thứ trong tuần</div>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_CHIPS.map((w) => {
                      const active = recurrenceWeekdays.includes(w.day);
                      return (
                        <button
                          key={w.day}
                          type="button"
                          onClick={() => toggleRecurrenceWeekday(w.day)}
                          className={`liquid-pill flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs'
                              : 'bg-[var(--surface)] text-[var(--text-muted)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] text-[var(--text-muted)]">Kết thúc</div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="rec-end"
                      checked={recurrenceEndMode === 'never'}
                      onChange={() => setRecurrenceEndMode('never')}
                      className="accent-[var(--accent)]"
                    />
                    Không dừng
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="rec-end"
                      checked={recurrenceEndMode === 'until'}
                      onChange={() => setRecurrenceEndMode('until')}
                      className="accent-[var(--accent)]"
                    />
                    Vào ngày
                    <input
                      type="date"
                      disabled={recurrenceEndMode !== 'until'}
                      value={recurrenceUntil}
                      onChange={(e) => {
                        setRecurrenceEndMode('until');
                        setRecurrenceUntil(e.target.value);
                      }}
                      className="rounded-xl border bg-[var(--surface)] px-2 py-0.5 text-[11px] outline-none disabled:opacity-45"
                    />
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="rec-end"
                      checked={recurrenceEndMode === 'count'}
                      onChange={() => setRecurrenceEndMode('count')}
                      className="accent-[var(--accent)]"
                    />
                    Sau
                    <input
                      type="number"
                      min={1}
                      max={365}
                      disabled={recurrenceEndMode !== 'count'}
                      value={recurrenceCount}
                      onChange={(e) => {
                        setRecurrenceEndMode('count');
                        setRecurrenceCount(Math.max(1, Number(e.target.value) || 1));
                      }}
                      className="w-16 rounded-xl border bg-[var(--surface)] px-2 py-0.5 text-center text-[11px] font-semibold outline-none disabled:opacity-45"
                    />
                    lần
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Tùy chọn riêng: Tập thiền */}
        {eventType === 'meditation' && (
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span>Không gian thiền</span>
            <Link
              href="/meditation"
              onClick={onClose}
              className="liquid-pill inline-flex shrink-0 items-center gap-1 rounded-xl bg-[var(--accent)] px-3 py-1.5 font-medium text-white"
            >
              <Leaf className="h-3.5 w-3.5" /> Mở
            </Link>
          </div>
        )}

        {/* Tùy chọn riêng: Bữa ăn + AI */}
        {eventType === 'meal' && (
          <div className="space-y-3 rounded-2xl border bg-[var(--surface-muted)]/40 p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                value={mealSlot}
                onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                className="w-full rounded-xl border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                {Object.entries(MEAL_SLOT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="Tên món ăn"
                className="w-full rounded-xl border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="liquid-pill inline-flex cursor-pointer items-center gap-1.5 rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium">
                <Camera className="h-3.5 w-3.5" />
                {mealImage ? 'Đổi ảnh' : 'Ảnh bữa ăn'}
                <input type="file" accept="image/*" onChange={handleUploadMealImage} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleAnalyzeMealAi}
                disabled={loadingAi}
                className="liquid-pill inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              >
                {loadingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Phân tích AI
              </button>
            </div>

            {mealImage && (
              <img
                src={mealImage}
                alt="Ảnh bữa ăn"
                className="max-h-44 w-full rounded-xl border object-cover"
              />
            )}

            {mealAiNote && (
              <p className="rounded-xl bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                {mealAiNote}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                { label: 'Calo', val: calories, set: setCalories },
                { label: 'Tinh bột (g)', val: carbs, set: setCarbs },
                { label: 'Đạm (g)', val: protein, set: setProtein },
                { label: 'Béo (g)', val: fat, set: setFat },
                { label: 'Đường (g)', val: sugar, set: setSugar },
              ].map((field) => (
                <div key={field.label}>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    {field.label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={field.val}
                    onChange={(e) => field.set(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border bg-[var(--surface)] px-2 py-1.5 text-xs font-medium outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tùy chọn riêng: Tập thể dục */}
        {eventType === 'workout' && (
          <div className="space-y-3 rounded-2xl border bg-[var(--surface-muted)]/40 p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {WORKOUT_SPORT_PRESETS.map((sport) => (
                <button
                  key={sport}
                  type="button"
                  onClick={() => setSportName(sport)}
                  className={`liquid-pill rounded-full border px-2.5 py-0.5 text-xs ${
                    sportName === sport
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                      : 'bg-[var(--surface)]'
                  }`}
                >
                  {sport}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={sportName}
              onChange={(e) => setSportName(e.target.value)}
              placeholder="Tên môn tập"
              className="w-full rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="number"
                min={0}
                value={caloriesBurned}
                onChange={(e) => setCaloriesBurned(Number(e.target.value) || 0)}
                placeholder="Calo tiêu thụ"
                className="w-full rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
              />
              <select
                value={intensity}
                onChange={(e) => setIntensity(e.target.value as WorkoutIntensity)}
                className="w-full rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
              >
                <option value="low">Nhẹ nhàng</option>
                <option value="medium">Trung bình</option>
                <option value="high">Cường độ cao</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={workoutExternalUrl}
                onChange={(e) => setWorkoutExternalUrl(e.target.value)}
                placeholder="https://www.strava.com/activities/..."
                className="flex-1 rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
              />
              {workoutExternalUrl && isSafeHttpUrl(workoutExternalUrl) && (
                <a
                  href={workoutExternalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border bg-[var(--surface)] px-2.5 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="liquid-pill inline-flex cursor-pointer items-center gap-1.5 rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium">
                <Camera className="h-3.5 w-3.5" />
                {workoutImage ? 'Đổi ảnh' : 'Ảnh buổi tập'}
                <input type="file" accept="image/*" onChange={handleUploadWorkoutImage} className="hidden" />
              </label>
              {workoutImage && (
                <button
                  type="button"
                  onClick={handleAnalyzeWorkoutAi}
                  disabled={loadingAi}
                  className="liquid-pill inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  {loadingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Đọc chỉ số AI
                </button>
              )}
            </div>
            {workoutImage && (
              <img
                src={workoutImage}
                alt="Ảnh buổi tập"
                className="max-h-44 w-full rounded-xl border object-cover"
              />
            )}
          </div>
        )}

        {/* Tùy chọn riêng: Thời gian tự học & Lịch học cố định */}
        {(eventType === 'self_study' || eventType === 'fixed_schedule') && (
          <div className="space-y-3 rounded-2xl border bg-[var(--surface-muted)]/40 p-3.5">
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
            >
              <option value="">-- Môn học (tùy chọn) --</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ? `${c.code} — ` : ''}
                  {c.name}
                </option>
              ))}
            </select>

            {eventType === 'self_study' && (
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border bg-[var(--surface)] p-2">
                {tasks.length === 0 && (
                  <p className="text-xs text-[var(--text-muted)]">Chưa có việc nào.</p>
                )}
                {tasks
                  .filter((t) => t.status !== 'done' || linkedTaskIds.includes(t.id))
                  .map((task) => {
                    const checked = linkedTaskIds.includes(task.id);
                    return (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-xs hover:bg-[var(--surface-muted)]"
                      >
                        <label className="flex flex-1 cursor-pointer items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleLinkedTask(task.id)}
                            className="accent-[var(--accent)]"
                          />
                          <span className={task.status === 'done' ? 'line-through opacity-60' : ''}>
                            {task.title}
                          </span>
                        </label>
                        {checked && (
                          <button
                            type="button"
                            onClick={() => toggleTaskDone(task.id)}
                            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] ${
                              task.status === 'done'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                : 'border text-[var(--text-muted)]'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            {task.status === 'done' ? 'Xong' : 'Hoàn tất'}
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {attachedPomodoros.length > 0 && (
              <div className="rounded-xl bg-[var(--surface)] p-2.5 text-xs">
                <div className="mb-1 font-medium">
                  Pomodoro: {attachedPomodoros.length} phiên ·{' '}
                  {attachedPomodoros.reduce((s, p) => s + p.focus_minutes, 0)} phút
                </div>
                <ul className="space-y-0.5 text-[var(--text-muted)]">
                  {attachedPomodoros.map((p) => (
                    <li key={p.id}>
                      • {p.label} — {p.focus_minutes}p
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Tùy chọn riêng: Giấc ngủ */}
        {eventType === 'sleep' && (
          <div className="space-y-2 rounded-2xl border bg-[var(--surface-muted)]/40 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Chất lượng giấc ngủ</span>
              <span className="text-[var(--text-muted)]">{sleepHours} giờ</span>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {(Object.keys(SLEEP_QUALITY_META) as SleepQuality[]).map((key) => {
                const meta = SLEEP_QUALITY_META[key];
                const active = sleepQuality === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSleepQuality(key);
                      setSleepManualOverride(true);
                    }}
                    className={`liquid-pill rounded-xl border px-3 py-2 text-left text-xs ${
                      active
                        ? `${meta.badgeClass} font-medium`
                        : 'bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Giá tiền */}
        {activeTypeConfig.hasCost && (
          <div>
            <input
              type="number"
              min={0}
              step={1000}
              value={costAmount || ''}
              onChange={(e) => setCostAmount(Number(e.target.value) || 0)}
              placeholder="Giá tiền (đ, tùy chọn)"
              className="w-full rounded-xl border bg-[var(--surface-muted)]/35 px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}

        {/* Ghi chú có định dạng (in đậm, nghiêng, gạch dưới, danh sách, liên kết) */}
        <RichNoteEditor
          value={journalNote}
          onChange={setJournalNote}
          placeholder="Ghi chú..."
        />

        {/* Biểu tượng, Màu sắc, Thông báo không giới hạn */}
        <div className="space-y-3 rounded-2xl border bg-[var(--surface-muted)]/30 p-3.5">
          <IconPicker
            value={icon}
            onChange={setIcon}
            allowClear
            accentColor={color ?? undefined}
          />

          <div className="flex flex-wrap items-center gap-2">
            {GOOGLE_EVENT_COLORS.map((swatch) => {
              const active = color?.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => setColor(swatch.hex)}
                  title={swatch.name}
                  aria-label={swatch.name}
                  style={{ backgroundColor: swatch.hex }}
                  className={`flex h-6 w-6 items-center justify-center rounded-full transition hover:scale-110 ${
                    active ? 'ring-2 ring-[var(--text)] ring-offset-2' : ''
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                </button>
              );
            })}
            <label
              className="liquid-pill inline-flex cursor-pointer items-center gap-1 rounded-full border bg-[var(--surface)] px-2.5 py-0.5 text-[11px]"
              title="Màu tùy ý"
            >
              <input
                type="color"
                value={color || activeTypeConfig.hex}
                onChange={(e) => setColor(e.target.value)}
                className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
              />
            </label>
            {color && (
              <button
                type="button"
                onClick={() => setColor(null)}
                className="text-[11px] text-[var(--text-muted)] underline"
              >
                Mặc định
              </button>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Bell className="h-3.5 w-3.5 text-[var(--accent)]" />
              {REMINDER_PRESETS.map((preset) => {
                const exists = reminders.includes(preset.minutes);
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() =>
                      exists ? removeReminder(preset.minutes) : addReminder(preset.minutes)
                    }
                    className={`liquid-pill rounded-full border px-2.5 py-0.5 text-[11px] ${
                      exists
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                        : 'bg-[var(--surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {exists ? '✓ ' : '+ '}
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1}
                value={customReminderVal}
                onChange={(e) => setCustomReminderVal(Math.max(1, Number(e.target.value) || 1))}
                className="w-18 rounded-xl border bg-[var(--surface)] px-2.5 py-1 text-xs outline-none"
              />
              <select
                value={customReminderUnit}
                onChange={(e) =>
                  setCustomReminderUnit(Number(e.target.value) as 1 | 60 | 1440 | 10080)
                }
                className="rounded-xl border bg-[var(--surface)] px-2.5 py-1 text-xs outline-none"
              >
                <option value={1}>phút</option>
                <option value={60}>giờ</option>
                <option value={1440}>ngày</option>
                <option value={10080}>tuần</option>
              </select>
              <button
                type="button"
                onClick={handleAddCustomReminder}
                className="liquid-pill inline-flex items-center gap-1 rounded-xl border bg-[var(--surface)] px-3 py-1 text-xs font-medium"
              >
                <Plus className="h-3 w-3" /> Thêm
              </button>
            </div>

            {reminders.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {reminders.map((m) => (
                  <span
                    key={m}
                    className="animate-pop-in inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium ring-1 ring-[var(--border)]"
                  >
                    <Bell className="h-2.5 w-2.5 text-[var(--accent)]" />
                    {formatReminderOffset(m)}
                    <button
                      type="button"
                      onClick={() => removeReminder(m)}
                      className="ml-0.5 text-[var(--text-muted)] hover:text-rose-600"
                      aria-label="Xóa thông báo"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Nút thao tác */}
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          {editingEvent ? (
            <button
              type="button"
              onClick={handleDelete}
              className="liquid-pill inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="liquid-pill rounded-xl border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="liquid-pill rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-medium text-white shadow-sm"
            >
              Lưu
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
