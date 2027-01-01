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
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import { GOOGLE_EVENT_COLORS, IconPicker } from '@/lib/icons';
import { REMINDER_PRESETS, formatReminderOffset } from '@/lib/domain/calendar-drag';
import type {
  CalendarEvent,
  EventType,
  MealSlot,
  SleepQuality,
  WorkoutIntensity,
} from '@/types/database';
import {
  EVENT_TYPE_CONFIG,
  WORKOUT_SPORT_PRESETS,
  compressImageToDataUrl,
  fromLocalDateTimeInputValue,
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
}

const EVENT_TYPES: EventType[] = [
  'meditation',
  'workout',
  'meal',
  'fixed_schedule',
  'self_study',
  'sleep',
];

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
}: EventModalProps) {
  const {
    profile,
    courses,
    tasks,
    pomodoroSessions,
    saveEvent,
    deleteEvent,
    toggleTaskDone,
    pushToast,
  } = useAppData();

  const [eventType, setEventType] = useState<EventType>(initialType);
  const [title, setTitle] = useState('');
  const [startValue, setStartValue] = useState('');
  const [endValue, setEndValue] = useState('');
  const [journalNote, setJournalNote] = useState('');
  const [costAmount, setCostAmount] = useState(0);
  const [courseId, setCourseId] = useState('');
  const [linkedTaskIds, setLinkedTaskIds] = useState<string[]>([]);
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState<string | null>(null);
  const [reminders, setReminders] = useState<number[]>([]);
  const [customReminderVal, setCustomReminderVal] = useState(15);
  const [customReminderUnit, setCustomReminderUnit] = useState<1 | 60 | 1440 | 10080>(1);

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

    if (editingEvent) {
      setEventType(editingEvent.event_type);
      setTitle(editingEvent.title);
      setStartValue(toLocalDateTimeInputValue(editingEvent.start_at));
      setEndValue(toLocalDateTimeInputValue(editingEvent.end_at));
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
    const defaultMins = EVENT_TYPE_CONFIG[initialType].defaultMinutes;
    const baseEnd = new Date(baseStart.getTime() + defaultMins * 60_000);

    setEventType(initialType);
    setTitle(initialType === 'meditation' ? 'Tập thiền' : initialType === 'sleep' ? 'Giấc ngủ' : '');
    setStartValue(toLocalDateTimeInputValue(baseStart.toISOString()));
    setEndValue(toLocalDateTimeInputValue(baseEnd.toISOString()));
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
  }, [open, editingEvent, initialType, initialStartIso]);

  // Khi người dùng đổi loại sự kiện lúc tạo mới -> tự gợi ý thời lượng mặc định
  const handleSelectType = (nextType: EventType) => {
    setEventType(nextType);
    if (!editingEvent && startValue) {
      const start = new Date(startValue);
      const mins = EVENT_TYPE_CONFIG[nextType].defaultMinutes;
      const end = new Date(start.getTime() + mins * 60_000);
      setEndValue(toLocalDateTimeInputValue(end.toISOString()));
    }
  };

  // Tự động gợi ý nhãn giấc ngủ khi thay đổi giờ ngủ / thức
  useEffect(() => {
    if (eventType !== 'sleep' || sleepManualOverride || !startValue || !endValue) return;
    const startIso = fromLocalDateTimeInputValue(startValue);
    const endIso = fromLocalDateTimeInputValue(endValue);
    setSleepQuality(
      classifySleepQuality(
        startIso,
        endIso,
        profile.target_bedtime,
        profile.target_sleep_hours
      )
    );
  }, [eventType, startValue, endValue, sleepManualOverride, profile.target_bedtime, profile.target_sleep_hours]);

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
      pushToast('Không thể đọc ảnh bữa ăn. Hãy chọn tệp ảnh hợp lệ.', 'error');
    }
  };

  const handleAnalyzeMealAi = async () => {
    if (!mealImage && !dishName.trim()) {
      pushToast('Hãy tải ảnh bữa ăn hoặc nhập tên món trước khi phân tích AI.', 'error');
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
      pushToast('Đã nhận diện xong dinh dưỡng bằng Gemini AI. Bạn hãy kiểm tra và sửa nếu cần.', 'success');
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
      pushToast('Hãy chọn ảnh chụp màn hình buổi tập (Lyfta, Google Fit...) trước.', 'error');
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
      pushToast('Đã đọc chỉ số buổi tập từ ảnh thành công!', 'success');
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
    if (!startValue || !endValue) return;
    const startIso = fromLocalDateTimeInputValue(startValue);
    const endIso = fromLocalDateTimeInputValue(endValue);
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      pushToast('Thời điểm kết thúc phải lớn hơn thời điểm bắt đầu.', 'error');
      return;
    }

    const fallbackTitle =
      eventType === 'meal'
        ? dishName.trim() || MEAL_SLOT_LABELS[mealSlot]
        : eventType === 'workout'
          ? sportName.trim() || 'Tập thể dục'
          : EVENT_TYPE_CONFIG[eventType].label;

    const finalCost = EVENT_TYPE_CONFIG[eventType].hasCost ? Math.max(0, costAmount) : 0;

    saveEvent({
      id: editingEvent?.id,
      title: title.trim() || fallbackTitle,
      event_type: eventType,
      start_at: startIso,
      end_at: endIso,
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
      `${editingEvent ? 'Đã cập nhật' : 'Đã thêm'} "${title.trim() || fallbackTitle}"${
        finalCost > 0 ? ' và đồng bộ sang Sổ chi tiêu' : ''
      }.`,
      'success'
    );
    onClose();
  };

  const handleDelete = () => {
    if (!editingEvent) return;
    deleteEvent(editingEvent.id);
    pushToast('Đã xóa sự kiện khỏi Lịch.', 'info');
    onClose();
  };

  const sleepHours =
    eventType === 'sleep' && startValue && endValue
      ? getSleepDurationHours(fromLocalDateTimeInputValue(startValue), fromLocalDateTimeInputValue(endValue))
      : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingEvent ? 'Chỉnh sửa sự kiện' : 'Thêm sự kiện mới vào Lịch'}
      subtitle="Mỗi sự kiện đều kèm phần ghi nhật ký và tự đồng bộ chi tiêu nếu có giá tiền"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Chọn loại sự kiện */}
        <div className="flex flex-wrap gap-1.5">
          {EVENT_TYPES.map((type) => {
            const cfg = EVENT_TYPE_CONFIG[type];
            const active = eventType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => handleSelectType(type)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? `${cfg.cardClass} font-semibold shadow-xs`
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${cfg.dotClass}`} />
                {cfg.label}
              </button>
            );
          })}
        </div>

        {/* Tiêu đề & Khoảng thời gian */}
        <div>
          <label className="mb-1 block text-xs font-medium">Tiêu đề sự kiện</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Ví dụ: ${EVENT_TYPE_CONFIG[eventType].label}...`}
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">Bắt đầu</label>
            <input
              type="datetime-local"
              required
              value={startValue}
              onChange={(e) => setStartValue(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Kết thúc</label>
            <input
              type="datetime-local"
              required
              value={endValue}
              onChange={(e) => setEndValue(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Tùy chọn riêng: Tập thiền */}
        {eventType === 'meditation' && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <span>Mở không gian thiên nhiên có tiếng ồn trắng và nhạc YouTube / Spotify.</span>
            <Link
              href="/meditation"
              onClick={onClose}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2f6f5e] px-3 py-1.5 font-medium text-white hover:opacity-90"
            >
              <Leaf className="h-3.5 w-3.5" /> Mở trang Thiền
            </Link>
          </div>
        )}

        {/* Tùy chọn riêng: Bữa ăn + AI */}
        {eventType === 'meal' && (
          <div className="space-y-3 rounded-xl border bg-[var(--surface-muted)]/50 p-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Bữa ăn</label>
                <select
                  value={mealSlot}
                  onChange={(e) => setMealSlot(e.target.value as MealSlot)}
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
                >
                  {Object.entries(MEAL_SLOT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Tên món ăn</label>
                <input
                  type="text"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="Ví dụ: Bún bò Huế, cơm tấm..."
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]">
                <Camera className="h-3.5 w-3.5" />
                {mealImage ? 'Đổi ảnh bữa ăn' : 'Chèn / chụp ảnh bữa ăn'}
                <input type="file" accept="image/*" onChange={handleUploadMealImage} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleAnalyzeMealAi}
                disabled={loadingAi}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f6f5e] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {loadingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Phân tích dinh dưỡng bằng Gemini AI
              </button>
            </div>

            {mealImage && (
              <img
                src={mealImage}
                alt="Ảnh bữa ăn"
                className="max-h-44 w-full rounded-lg border object-cover"
              />
            )}

            {mealAiNote && (
              <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Ghi chú từ AI: {mealAiNote} (bạn có thể chỉnh lại các số bên dưới trước khi lưu)
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {[
                { label: 'Calo (kcal)', val: calories, set: setCalories },
                { label: 'Tinh bột (g)', val: carbs, set: setCarbs },
                { label: 'Đạm (g)', val: protein, set: setProtein },
                { label: 'Chất béo (g)', val: fat, set: setFat },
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
                    className="w-full rounded-lg border bg-[var(--surface)] px-2 py-1.5 text-xs font-medium outline-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tùy chọn riêng: Tập thể dục */}
        {eventType === 'workout' && (
          <div className="space-y-3 rounded-xl border bg-[var(--surface-muted)]/50 p-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Bộ môn tập (chọn hoặc tự nhập)</label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {WORKOUT_SPORT_PRESETS.map((sport) => (
                  <button
                    key={sport}
                    type="button"
                    onClick={() => setSportName(sport)}
                    className={`rounded-full border px-2.5 py-0.5 text-xs transition ${
                      sportName === sport
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                        : 'bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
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
                placeholder="Hoặc nhập tên môn tập khác..."
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Calo tiêu thụ (kcal)</label>
                <input
                  type="number"
                  min={0}
                  value={caloriesBurned}
                  onChange={(e) => setCaloriesBurned(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Cường độ</label>
                <select
                  value={intensity}
                  onChange={(e) => setIntensity(e.target.value as WorkoutIntensity)}
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
                >
                  <option value="low">Nhẹ nhàng</option>
                  <option value="medium">Trung bình</option>
                  <option value="high">Cường độ cao</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Đường dẫn buổi tập bên ngoài (Lyfta, Strava, Google Fit...)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={workoutExternalUrl}
                  onChange={(e) => setWorkoutExternalUrl(e.target.value)}
                  placeholder="https://www.strava.com/activities/..."
                  className="flex-1 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
                />
                {workoutExternalUrl && isSafeHttpUrl(workoutExternalUrl) && (
                  <a
                    href={workoutExternalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border bg-[var(--surface)] px-2.5 text-xs hover:bg-[var(--surface-muted)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Mở
                  </a>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]">
                <Camera className="h-3.5 w-3.5" />
                {workoutImage ? 'Đổi ảnh buổi tập' : 'Chèn ảnh buổi tập / ảnh chụp app'}
                <input type="file" accept="image/*" onChange={handleUploadWorkoutImage} className="hidden" />
              </label>
              {workoutImage && (
                <button
                  type="button"
                  onClick={handleAnalyzeWorkoutAi}
                  disabled={loadingAi}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#2f6f5e] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
                >
                  {loadingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Đọc chỉ số từ ảnh bằng AI
                </button>
              )}
            </div>

            {workoutImage && (
              <img
                src={workoutImage}
                alt="Ảnh buổi tập"
                className="max-h-44 w-full rounded-lg border object-cover"
              />
            )}
          </div>
        )}

        {/* Tùy chọn riêng: Thời gian tự học & Lịch học cố định */}
        {(eventType === 'self_study' || eventType === 'fixed_schedule') && (
          <div className="space-y-3 rounded-xl border bg-[var(--surface-muted)]/50 p-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium">Môn học liên kết (tùy chọn)</label>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-sm outline-none"
              >
                <option value="">-- Không gắn môn học --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} — ` : ''}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {eventType === 'self_study' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Việc cần làm sẽ xử lý trong khung giờ này
                </label>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border bg-[var(--surface)] p-2">
                  {tasks.length === 0 && (
                    <p className="text-xs text-[var(--text-muted)]">Chưa có việc nào trong To-do.</p>
                  )}
                  {tasks
                    .filter((t) => t.status !== 'done' || linkedTaskIds.includes(t.id))
                    .map((task) => {
                      const checked = linkedTaskIds.includes(task.id);
                      return (
                        <div
                          key={task.id}
                          className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-[var(--surface-muted)]"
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
                              title="Đánh dấu hoàn thành việc này"
                              className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] ${
                                task.status === 'done'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                                  : 'border text-[var(--text-muted)] hover:bg-[var(--surface)]'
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
              </div>
            )}

            {attachedPomodoros.length > 0 && (
              <div className="rounded-lg bg-[var(--surface)] p-2.5 text-xs">
                <div className="mb-1 font-medium">
                  Phiên Pomodoro đã ghi ({attachedPomodoros.length} phiên ·{' '}
                  {attachedPomodoros.reduce((s, p) => s + p.focus_minutes, 0)} phút)
                </div>
                <ul className="space-y-0.5 text-[var(--text-muted)]">
                  {attachedPomodoros.map((p) => (
                    <li key={p.id}>
                      • {p.label} — {p.focus_minutes} phút
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Tùy chọn riêng: Giấc ngủ */}
        {eventType === 'sleep' && (
          <div className="space-y-2 rounded-xl border bg-[var(--surface-muted)]/50 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Đánh giá chất lượng giấc ngủ</span>
              <span className="text-[var(--text-muted)]">Thời lượng: {sleepHours} giờ</span>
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
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                      active
                        ? `${meta.badgeClass} font-medium`
                        : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Giá tiền (nếu loại sự kiện hỗ trợ chi phí) */}
        {EVENT_TYPE_CONFIG[eventType].hasCost && (
          <div>
            <label className="mb-1 block text-xs font-medium">
              Giá tiền phát sinh (đ, tùy chọn)
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              value={costAmount || ''}
              onChange={(e) => setCostAmount(Number(e.target.value) || 0)}
              placeholder="Ví dụ: 35000 (tự động đồng bộ sang Sổ chi tiêu)"
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}

        {/* Tùy biến Google Calendar: Icon, Màu sắc, Thông báo không giới hạn */}
        <div className="space-y-3 rounded-xl border bg-[var(--surface-muted)]/35 p-3.5">
          <div>
            <label className="mb-1.5 block text-xs font-medium">Biểu tượng sự kiện</label>
            <IconPicker
              value={icon}
              onChange={setIcon}
              allowClear
              accentColor={color ?? undefined}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium">Màu sắc sự kiện</label>
              {color && (
                <button
                  type="button"
                  onClick={() => setColor(null)}
                  className="text-[11px] text-[var(--text-muted)] underline hover:text-[var(--text)]"
                >
                  Đặt lại mặc định
                </button>
              )}
            </div>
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
                      active ? 'ring-2 ring-offset-2 ring-[var(--text)]' : ''
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
              <label
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border bg-[var(--surface)] px-2.5 py-0.5 text-[11px] hover:bg-[var(--surface-muted)]"
                title="Chọn màu tùy ý"
              >
                <input
                  type="color"
                  value={color || EVENT_TYPE_CONFIG[eventType].hex}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                />
                Tùy chọn
              </label>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-medium">
              <Bell className="h-3.5 w-3.5 text-[var(--accent)]" />
              Thông báo nhắc trước (không giới hạn số lượng)
            </label>

            <div className="flex flex-wrap gap-1.5">
              {REMINDER_PRESETS.map((preset) => {
                const exists = reminders.includes(preset.minutes);
                return (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() =>
                      exists ? removeReminder(preset.minutes) : addReminder(preset.minutes)
                    }
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      exists
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                        : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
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
                className="w-20 rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs outline-none"
              />
              <select
                value={customReminderUnit}
                onChange={(e) =>
                  setCustomReminderUnit(Number(e.target.value) as 1 | 60 | 1440 | 10080)
                }
                className="rounded-lg border bg-[var(--surface)] px-2.5 py-1 text-xs outline-none"
              >
                <option value={1}>phút</option>
                <option value={60}>giờ</option>
                <option value={1440}>ngày</option>
                <option value={10080}>tuần</option>
              </select>
              <button
                type="button"
                onClick={handleAddCustomReminder}
                className="inline-flex items-center gap-1 rounded-lg border bg-[var(--surface)] px-3 py-1 text-xs font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              >
                <Plus className="h-3 w-3" /> Thêm thông báo
              </button>
            </div>

            {reminders.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {reminders.map((m) => (
                  <span
                    key={m}
                    className="animate-pop-in inline-flex items-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium shadow-xs ring-1 ring-[var(--border)]"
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

        {/* Ghi chú nhật ký */}
        <div>
          <label className="mb-1 block text-xs font-medium">
            Ghi chú nhật ký trong khoảng thời gian này
          </label>
          <textarea
            rows={3}
            value={journalNote}
            onChange={(e) => setJournalNote(e.target.value)}
            placeholder="Hôm nay bạn cảm thấy thế nào trong khung giờ này?"
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        {/* Nút thao tác */}
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          {editingEvent ? (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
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
              className="rounded-lg border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              {editingEvent ? 'Lưu thay đổi' : 'Thêm vào Lịch'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
