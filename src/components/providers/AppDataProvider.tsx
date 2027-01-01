'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  AppSnapshot,
  CalendarEvent,
  Course,
  CourseDeadline,
  CustomEventType,
  ExternalConnection,
  ExternalProvider,
  Goal12W,
  GoalMilestone,
  Habit,
  HabitLog,
  MeditationTrack,
  PageBackground,
  PomodoroSession,
  Task,
  TaskCategory,
  Transaction,
  TransactionCategory,
  UserProfile,
  WaterLog,
} from '@/types/database';
import { createSeedSnapshot } from '@/lib/data/seed';
import { getDueEventReminders, type DueEventReminder } from '@/lib/domain/calendar-drag';
import { computeEventExpenseSync } from '@/lib/domain/finance-sync';
import { createDefaultLinkedHabits } from '@/lib/domain/habit-analytics';
import { classifySleepQuality, computeWakeDate } from '@/lib/domain/sleep-classifier';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  buildEventMetadata,
  buildSupabaseDefaultHabits,
  fetchAllPagedRows,
  isUuid,
  mapPageBackgroundRowsToRecord,
  normalizeCalendarEventRow,
  normalizeProfileRow,
  normalizeTransactionRow,
  normalizeWaterLogRow,
  toUuidOrNull,
  type PageBackgroundRow,
} from '@/lib/supabase/mappers';
import { formatLocalDateStr, generateId } from '@/lib/utils';

const STORAGE_KEY = 'personal-dashboard-snapshot-v1';

interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface AppDataContextValue extends AppSnapshot {
  hydrated: boolean;
  storageMode: 'local' | 'supabase';
  isSyncing: boolean;
  userEmail: string | null;
  syncNow: () => Promise<void>;
  toasts: ToastMessage[];
  activeReminders: Task[];
  activeEventReminders: DueEventReminder[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  dismissReminder: (taskId: string) => void;
  dismissEventReminder: (key: string) => void;
  // Hồ sơ
  updateProfile: (patch: Partial<UserProfile>) => void;
  // Lịch trung tâm
  saveEvent: (
    eventInput: Omit<CalendarEvent, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ) => CalendarEvent;
  deleteEvent: (eventId: string) => void;
  // Nước uống
  addWaterLog: (input: Omit<WaterLog, 'id' | 'created_at'>) => WaterLog;
  deleteWaterLog: (waterLogId: string) => void;
  // Thu chi
  saveTransaction: (
    input: Omit<Transaction, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ) => Transaction;
  deleteTransaction: (txId: string) => void;
  addTransactionCategory: (input: Omit<TransactionCategory, 'id'>) => TransactionCategory;
  deleteTransactionCategory: (catId: string) => void;
  // Việc cần làm
  saveTask: (
    input: Omit<Task, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ) => Task;
  toggleTaskDone: (taskId: string) => void;
  deleteTask: (taskId: string) => void;
  addTaskCategory: (input: Omit<TaskCategory, 'id' | 'is_system'>) => TaskCategory;
  deleteTaskCategory: (catId: string) => void;
  reorderTasks: (orderedTaskIds: string[]) => void;
  // Thói quen (Habit Tracker)
  saveHabit: (input: Omit<Habit, 'id' | 'created_at'> & { id?: string }) => Habit;
  deleteHabit: (habitId: string) => void;
  toggleHabitLog: (habitId: string, dateStr: string, nextCompleted: boolean) => void;
  // Hình nền từng trang
  setPageBackground: (pathname: string, background: PageBackground | null) => void;
  // Loại sự kiện tùy chỉnh, màu mặc định & thứ tự "Lịch của tôi"
  addCustomEventType: (input: Omit<CustomEventType, 'id'>) => CustomEventType;
  deleteCustomEventType: (id: string) => void;
  setEventTypeColor: (eventType: string, color: string | null) => void;
  setEventTypeOrder: (orderedIds: string[]) => void;
  // Học tập (Giai đoạn 2)
  saveCourse: (input: Omit<Course, 'id'> & { id?: string }) => Course;
  deleteCourse: (courseId: string) => void;
  saveDeadline: (input: Omit<CourseDeadline, 'id'> & { id?: string }) => CourseDeadline;
  toggleDeadlineDone: (deadlineId: string) => void;
  deleteDeadline: (deadlineId: string) => void;
  // Kế hoạch 12 tuần (Giai đoạn 2)
  saveGoal: (input: Omit<Goal12W, 'id'> & { id?: string }) => Goal12W;
  deleteGoal: (goalId: string) => void;
  saveMilestone: (input: Omit<GoalMilestone, 'id'> & { id?: string }) => GoalMilestone;
  deleteMilestone: (milestoneId: string) => void;
  // Pomodoro (Giai đoạn 2)
  recordPomodoroSession: (
    input: Omit<PomodoroSession, 'id' | 'event_id'> & { event_id?: string | null }
  ) => PomodoroSession;
  // Thiền (Giai đoạn 3)
  addMeditationTrack: (input: Omit<MeditationTrack, 'id' | 'created_at'>) => MeditationTrack;
  deleteMeditationTrack: (trackId: string) => void;
  // Kết nối ngoài & Quản lý dữ liệu (Giai đoạn 4)
  updateConnection: (
    provider: ExternalProvider,
    patch: Partial<ExternalConnection>
  ) => void;
  resetToSampleData: () => void;
  clearAllData: () => void;
  signOut: () => Promise<void>;
  importExternalWorkouts: (events: CalendarEvent[]) => number;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function emptySnapshot(baseProfile: UserProfile): AppSnapshot {
  return {
    isSampleData: false,
    profile: baseProfile,
    events: [],
    waterLogs: [],
    transactionCategories: [
      { id: 'fcat-food', slug: 'food', name: 'Ăn uống', type: 'expense', color: '#f59e0b' },
      { id: 'fcat-sport', slug: 'sport', name: 'Thể thao', type: 'expense', color: '#10b981' },
      { id: 'fcat-study', slug: 'study', name: 'Học tập & Cà phê', type: 'expense', color: '#3b82f6' },
      { id: 'fcat-transport', slug: 'transport', name: 'Di chuyển', type: 'expense', color: '#6366f1' },
      { id: 'fcat-other-exp', slug: 'other_expense', name: 'Chi khác', type: 'expense', color: '#64748b' },
      { id: 'fcat-allowance', slug: 'allowance', name: 'Trợ cấp', type: 'income', color: '#14b8a6' },
      { id: 'fcat-salary', slug: 'salary', name: 'Thu nhập / Làm thêm', type: 'income', color: '#22c55e' },
      { id: 'fcat-other-inc', slug: 'other_income', name: 'Thu khác', type: 'income', color: '#0ea5e9' },
    ],
    transactions: [],
    taskCategories: [
      { id: 'tcat-study', slug: 'study', name: 'Học tập', color: '#3b82f6', is_system: true },
      { id: 'tcat-goal', slug: 'goal_12w', name: 'Mục tiêu 12 tuần', color: '#2f6f5e', is_system: true },
      { id: 'tcat-personal', slug: 'personal', name: 'Cá nhân', color: '#8b5cf6', is_system: false },
    ],
    tasks: [],
    courses: [],
    deadlines: [],
    goals: [],
    milestones: [],
    pomodoroSessions: [],
    meditationTracks: [],
    connections: [
      { provider: 'google_calendar', status: 'disconnected', external_account_label: '', last_synced_at: null },
      { provider: 'strava', status: 'disconnected', external_account_label: '', last_synced_at: null },
      { provider: 'notion', status: 'disconnected', external_account_label: '', last_synced_at: null },
    ],
    habits: createDefaultLinkedHabits(),
    habitLogs: [],
    pageBackgrounds: {},
    customEventTypes: [],
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => createSeedSnapshot());
  const [hydrated, setHydrated] = useState(false);
  const [supabaseLoaded, setSupabaseLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dismissedReminderIds, setDismissedReminderIds] = useState<Set<string>>(new Set());
  const [dismissedEventReminderKeys, setDismissedEventReminderKeys] = useState<Set<string>>(
    new Set()
  );
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const lastRefreshRef = useRef<number>(0);
  const lastSyncErrorToastRef = useRef<number>(0);

  const assertOk = <T extends { error: { message: string } | null }>(res: T): T => {
    if (res.error) throw new Error(res.error.message);
    return res;
  };

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notifySyncError = useCallback(
    (err: unknown) => {
      const now = Date.now();
      if (now - lastSyncErrorToastRef.current < 4000) return;
      lastSyncErrorToastRef.current = now;
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      pushToast(`Đồng bộ Supabase thất bại: ${msg}`, 'error');
    },
    [pushToast]
  );

  const refreshFromSupabase = useCallback(
    async (force = false) => {
      if (!isSupabaseConfigured()) return;
      const now = Date.now();
      if (!force && now - lastRefreshRef.current < 8000) return;
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        setSupabaseLoaded(true);
        return;
      }
      lastRefreshRef.current = now;
      setUserEmail(data.user.email ?? null);
      const uid = data.user.id;
      setIsSyncing(true);
      try {
        const [
          profRes,
          evRes,
          waterRes,
          txCatRes,
          txRes,
          taskCatRes,
          taskRes,
          courseRes,
          dlRes,
          goalRes,
          msRes,
          pomoRes,
          trackRes,
          habitsRes,
          habitLogsRes,
          bgRes,
          customTypesRes,
        ] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
          fetchAllPagedRows(async (from, to) =>
            await supabase
              .from('calendar_events')
              .select('*')
              .eq('user_id', uid)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          fetchAllPagedRows(async (from, to) =>
            await supabase
              .from('water_logs')
              .select('*')
              .eq('user_id', uid)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          supabase.from('transaction_categories').select('*').eq('user_id', uid),
          fetchAllPagedRows(async (from, to) =>
            await supabase
              .from('transactions')
              .select('*')
              .eq('user_id', uid)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          supabase.from('task_categories').select('*').eq('user_id', uid),
          supabase.from('tasks').select('*').eq('user_id', uid),
          supabase.from('courses').select('*').eq('user_id', uid),
          supabase.from('course_deadlines').select('*').eq('user_id', uid),
          supabase.from('goals_12w').select('*').eq('user_id', uid),
          supabase.from('goal_milestones').select('*').eq('user_id', uid),
          supabase.from('pomodoro_sessions').select('*').eq('user_id', uid),
          supabase.from('meditation_tracks').select('*').eq('user_id', uid),
          supabase
            .from('habits')
            .select('*')
            .eq('user_id', uid)
            .order('created_at', { ascending: true }),
          fetchAllPagedRows(async (from, to) =>
            await supabase
              .from('habit_logs')
              .select('*')
              .eq('user_id', uid)
              .order('id', { ascending: true })
              .range(from, to)
          ),
          supabase.from('page_backgrounds').select('*').eq('user_id', uid),
          supabase.from('custom_event_types').select('*').eq('user_id', uid),
        ]);

        const firstError =
          profRes.error ||
          evRes.error ||
          waterRes.error ||
          txRes.error ||
          taskRes.error ||
          habitsRes.error ||
          habitLogsRes.error ||
          bgRes.error;
        if (firstError) {
          notifySyncError(new Error(firstError.message));
        }

        let loadedHabits: Habit[] | undefined;
        if (!habitsRes.error && Array.isArray(habitsRes.data)) {
          if (habitsRes.data.length === 0) {
            loadedHabits = buildSupabaseDefaultHabits(() => generateId('habit'));
            const seedRes = await supabase.from('habits').upsert(
              loadedHabits.map((h) => ({
                id: h.id,
                user_id: uid,
                name: h.name,
                icon: h.icon,
                color: h.color,
                weekly_target: h.weekly_target,
                linked_source: h.linked_source ?? null,
                created_at: h.created_at,
              }))
            );
            if (seedRes.error) notifySyncError(new Error(seedRes.error.message));
          } else {
            loadedHabits = habitsRes.data as Habit[];
          }
        }

        const loadedHabitLogs =
          !habitLogsRes.error && Array.isArray(habitLogsRes.data)
            ? (habitLogsRes.data as HabitLog[])
            : undefined;

        const loadedBackgrounds =
          !bgRes.error && Array.isArray(bgRes.data)
            ? mapPageBackgroundRowsToRecord(bgRes.data as PageBackgroundRow[])
            : undefined;

        const loadedCustomTypes =
          !customTypesRes.error && Array.isArray(customTypesRes.data)
            ? (customTypesRes.data as Array<{
                id: string;
                label: string;
                color: string;
                default_minutes: number;
                has_cost: boolean;
              }>).map((row) => ({
                id: row.id,
                label: row.label,
                color: row.color || '#6366f1',
                defaultMinutes: Number(row.default_minutes) || 60,
                hasCost: Boolean(row.has_cost),
              }))
            : undefined;

        setSnapshot((prev) => ({
          ...prev,
          isSampleData: false,
          profile: profRes.data
            ? normalizeProfileRow(prev.profile, profRes.data as Partial<UserProfile>)
            : prev.profile,
          events:
            !evRes.error && Array.isArray(evRes.data)
              ? (evRes.data as CalendarEvent[]).map(normalizeCalendarEventRow)
              : prev.events,
          waterLogs:
            !waterRes.error && Array.isArray(waterRes.data)
              ? (waterRes.data as WaterLog[]).map(normalizeWaterLogRow)
              : prev.waterLogs,
          transactionCategories:
            !txCatRes.error && Array.isArray(txCatRes.data) && txCatRes.data.length > 0
              ? (txCatRes.data as TransactionCategory[])
              : prev.transactionCategories,
          transactions:
            !txRes.error && Array.isArray(txRes.data)
              ? (txRes.data as Transaction[]).map(normalizeTransactionRow)
              : prev.transactions,
          taskCategories:
            !taskCatRes.error && Array.isArray(taskCatRes.data) && taskCatRes.data.length > 0
              ? (taskCatRes.data as TaskCategory[])
              : prev.taskCategories,
          tasks:
            !taskRes.error && Array.isArray(taskRes.data)
              ? (taskRes.data as Task[])
              : prev.tasks,
          courses:
            !courseRes.error && Array.isArray(courseRes.data)
              ? (courseRes.data as Course[])
              : prev.courses,
          deadlines:
            !dlRes.error && Array.isArray(dlRes.data)
              ? (dlRes.data as CourseDeadline[])
              : prev.deadlines,
          goals:
            !goalRes.error && Array.isArray(goalRes.data)
              ? (goalRes.data as Goal12W[])
              : prev.goals,
          milestones:
            !msRes.error && Array.isArray(msRes.data)
              ? (msRes.data as GoalMilestone[])
              : prev.milestones,
          pomodoroSessions:
            !pomoRes.error && Array.isArray(pomoRes.data)
              ? (pomoRes.data as PomodoroSession[])
              : prev.pomodoroSessions,
          meditationTracks:
            !trackRes.error && Array.isArray(trackRes.data)
              ? (trackRes.data as MeditationTrack[])
              : prev.meditationTracks,
          habits: loadedHabits ?? prev.habits,
          habitLogs: loadedHabitLogs ?? prev.habitLogs,
          pageBackgrounds: loadedBackgrounds ?? prev.pageBackgrounds,
          customEventTypes: loadedCustomTypes ?? prev.customEventTypes,
        }));
      } catch (err) {
        notifySyncError(err);
      } finally {
        setIsSyncing(false);
        setSupabaseLoaded(true);
      }
    },
    [notifySyncError]
  );

  const syncNow = useCallback(async () => {
    await refreshFromSupabase(true);
  }, [refreshFromSupabase]);

  // Khởi nạp dữ liệu từ localStorage (và đồng bộ Supabase nếu đã cấu hình)
  useEffect(() => {
    const configured = isSupabaseConfigured();
    setStorageMode(configured ? 'supabase' : 'local');

    if (!configured) {
      setSupabaseLoaded(true);
    }

    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppSnapshot>;
        if (parsed && parsed.profile && Array.isArray(parsed.events)) {
          setSnapshot((prev) => ({
            ...prev,
            ...parsed,
            habits:
              Array.isArray(parsed.habits) && parsed.habits.length > 0
                ? parsed.habits
                : createDefaultLinkedHabits(),
            habitLogs: Array.isArray(parsed.habitLogs) ? parsed.habitLogs : [],
            pageBackgrounds:
              parsed.pageBackgrounds && typeof parsed.pageBackgrounds === 'object'
                ? parsed.pageBackgrounds
                : {},
            customEventTypes: Array.isArray(parsed.customEventTypes)
              ? parsed.customEventTypes
              : [],
          }));
        }
      }
    } catch {
      // Bỏ qua nếu dữ liệu cục bộ bị hỏng, giữ nguyên seed
    }

    if (configured) {
      void refreshFromSupabase(true);
    }

    setHydrated(true);

    // Đăng ký Service Worker hỗ trợ cài PWA & thông báo đẩy
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [refreshFromSupabase]);

  // Tự động tải lại dữ liệu Supabase khi quay lại tab/ứng dụng (đồng bộ giữa laptop và điện thoại)
  useEffect(() => {
    if (storageMode !== 'supabase') return;
    const onFocus = () => {
      void refreshFromSupabase(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void refreshFromSupabase(false);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [storageMode, refreshFromSupabase]);

  // Lưu tự động vào localStorage (chỉ ghi sau khi Supabase đã nạp xong nếu đang bật Supabase)
  useEffect(() => {
    if (!hydrated || (storageMode === 'supabase' && !supabaseLoaded)) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      pushToast('Bộ nhớ trình duyệt đã đầy, hãy giảm bớt ảnh lớn.', 'error');
    }
  }, [snapshot, hydrated, storageMode, supabaseLoaded, pushToast]);

  // Cập nhật mốc thời gian mỗi 30 giây để kiểm tra nhắc việc & nhắc sự kiện
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Kiểm tra nhắc nhở việc cần làm & sự kiện
  const activeReminders = snapshot.tasks.filter((task) => {
    if (task.status === 'done' || !task.remind_at) return false;
    if (dismissedReminderIds.has(task.id)) return false;
    return new Date(task.remind_at).getTime() <= nowTick;
  });

  const activeEventReminders = getDueEventReminders(
    snapshot.events,
    nowTick,
    dismissedEventReminderKeys
  );

  useEffect(() => {
    if (!hydrated || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }
    if (activeReminders.length > 0) {
      const latest = activeReminders[0];
      const notifiedKey = `notified-${latest.id}-${latest.remind_at}`;
      if (!window.sessionStorage.getItem(notifiedKey)) {
        window.sessionStorage.setItem(notifiedKey, '1');
        try {
          new Notification('Nhắc việc — LEAF', {
            body: latest.title,
            icon: '/icons/icon.svg',
          });
        } catch {
          // Một số trình duyệt mobile yêu cầu Service Worker showNotification
        }
      }
    }
    if (activeEventReminders.length > 0) {
      const latestEv = activeEventReminders[0];
      const evNotifiedKey = `notified-ev-${latestEv.key}`;
      if (!window.sessionStorage.getItem(evNotifiedKey)) {
        window.sessionStorage.setItem(evNotifiedKey, '1');
        try {
          new Notification('Nhắc lịch — LEAF', {
            body: latestEv.event.title,
            icon: '/icons/icon.svg',
          });
        } catch {
          // Bỏ qua nếu trình duyệt chặn Notification trực tiếp
        }
      }
    }
  }, [hydrated, activeReminders, activeEventReminders]);

  const dismissReminder = useCallback((taskId: string) => {
    setDismissedReminderIds((prev) => new Set(prev).add(taskId));
  }, []);

  const dismissEventReminder = useCallback((key: string) => {
    setDismissedEventReminderKeys((prev) => new Set(prev).add(key));
  }, []);

  // Đồng bộ nền sang Supabase (nếu đã đăng nhập) kèm báo lỗi rõ ràng
  const syncSupabase = useCallback(
    async (task: (supabase: NonNullable<ReturnType<typeof createSupabaseBrowserClient>>, userId: string) => Promise<void>) => {
      if (!isSupabaseConfigured()) return;
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      try {
        await task(supabase, data.user.id);
      } catch (err) {
        notifySyncError(err);
      }
    },
    [notifySyncError]
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setSnapshot((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      void syncSupabase(async (supabase, uid) => {
        const cleanPatch = { ...patch };
        delete (cleanPatch as { id?: string }).id;
        assertOk(await supabase.from('profiles').update(cleanPatch).eq('id', uid));
      });
    },
    [syncSupabase]
  );

  const saveEvent = useCallback(
    (
      eventInput: Omit<CalendarEvent, 'id' | 'created_at' | 'updated_at'> & { id?: string }
    ): CalendarEvent => {
      const nowIso = new Date().toISOString();
      const id = eventInput.id || generateId('ev');
      let saved!: CalendarEvent;
      let syncTxAction: ReturnType<typeof computeEventExpenseSync> = { kind: 'noop' };
      let createdTx: Transaction | null = null;

      setSnapshot((prev) => {
        const existing = prev.events.find((e) => e.id === id);
        let sleepDetails = eventInput.sleep;
        if (eventInput.event_type === 'sleep') {
          const wakeDate = computeWakeDate(eventInput.end_at);
          sleepDetails = {
            wake_date: wakeDate,
            quality_label:
              eventInput.sleep?.quality_label ??
              classifySleepQuality(
                eventInput.start_at,
                eventInput.end_at,
                prev.profile.target_bedtime,
                prev.profile.target_sleep_hours
              ),
          };
        }

        saved = {
          ...eventInput,
          id,
          sleep: sleepDetails,
          cost_amount: Math.max(0, Math.round(Number(eventInput.cost_amount) || 0)),
          created_at: existing?.created_at ?? nowIso,
          updated_at: nowIso,
        };

        const nextEvents = existing
          ? prev.events.map((e) => (e.id === id ? saved : e))
          : [...prev.events, saved];

        // Đồng bộ hai chiều với Sổ chi tiêu
        const existingTx = prev.transactions.find((tx) => tx.linked_event_id === id);
        const occurredOn = formatLocalDateStr(new Date(saved.start_at));
        const action = computeEventExpenseSync(
          existingTx,
          {
            sourceKind: 'event',
            sourceId: id,
            eventType: saved.event_type,
            title: saved.title,
            occurredOn,
            amount: saved.cost_amount,
            note: existingTx?.note || 'Tự động đồng bộ từ Lịch',
          },
          prev.transactionCategories
        );
        syncTxAction = action;

        let nextTransactions = prev.transactions;
        if (action.kind === 'create') {
          createdTx = {
            ...action.payload,
            id: generateId('tx'),
            created_at: nowIso,
            updated_at: nowIso,
          };
          nextTransactions = [...prev.transactions, createdTx];
        } else if (action.kind === 'update') {
          nextTransactions = prev.transactions.map((tx) =>
            tx.id === action.transactionId ? { ...tx, ...action.patch, updated_at: nowIso } : tx
          );
        } else if (action.kind === 'delete') {
          nextTransactions = prev.transactions.filter((tx) => tx.id !== action.transactionId);
        }

        return {
          ...prev,
          events: nextEvents,
          transactions: nextTransactions,
        };
      });

      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('calendar_events').upsert({
              id: saved.id,
              user_id: uid,
              title: saved.title,
              event_type: saved.event_type,
              start_at: saved.start_at,
              end_at: saved.end_at,
              journal_note: saved.journal_note,
              cost_amount: saved.cost_amount,
              icon: saved.icon ?? null,
              color: saved.color ?? null,
              reminders: saved.reminders ?? [],
              course_id: toUuidOrNull(saved.course_id),
              external_source: saved.external_source || null,
              external_id: saved.external_id || null,
              metadata: buildEventMetadata(saved),
            })
          );

          if (syncTxAction.kind === 'create' && createdTx) {
            assertOk(
              await supabase.from('transactions').upsert({
                id: createdTx.id,
                user_id: uid,
                type: createdTx.type,
                title: createdTx.title,
                amount: createdTx.amount,
                occurred_on: createdTx.occurred_on,
                category_id: toUuidOrNull(createdTx.category_id),
                note: createdTx.note,
                linked_event_id: saved.id,
                linked_water_log_id: null,
              })
            );
          } else if (syncTxAction.kind === 'update' && isUuid(syncTxAction.transactionId)) {
            assertOk(
              await supabase
                .from('transactions')
                .update({
                  ...syncTxAction.patch,
                  category_id: toUuidOrNull(syncTxAction.patch.category_id),
                  updated_at: nowIso,
                })
                .eq('id', syncTxAction.transactionId)
                .eq('user_id', uid)
            );
          } else if (syncTxAction.kind === 'delete' && isUuid(syncTxAction.transactionId)) {
            assertOk(
              await supabase
                .from('transactions')
                .delete()
                .eq('id', syncTxAction.transactionId)
                .eq('user_id', uid)
            );
          }
        });
      }

      return saved;
    },
    [syncSupabase]
  );

  const deleteEvent = useCallback(
    (eventId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        events: prev.events.filter((e) => e.id !== eventId),
        transactions: prev.transactions.filter((tx) => tx.linked_event_id !== eventId),
        pomodoroSessions: prev.pomodoroSessions.map((p) =>
          p.event_id === eventId ? { ...p, event_id: null } : p
        ),
      }));
      if (isUuid(eventId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('calendar_events').delete().eq('id', eventId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const addWaterLog = useCallback(
    (input: Omit<WaterLog, 'id' | 'created_at'>): WaterLog => {
      const nowIso = new Date().toISOString();
      const created: WaterLog = {
        ...input,
        id: generateId('water'),
        cost_amount: Math.max(0, Math.round(Number(input.cost_amount) || 0)),
        created_at: nowIso,
      };
      let createdTx: Transaction | null = null;

      setSnapshot((prev) => {
        const action = computeEventExpenseSync(
          undefined,
          {
            sourceKind: 'water',
            sourceId: created.id,
            title: created.drink_type,
            occurredOn: created.log_date,
            amount: created.cost_amount,
            note: 'Tự động đồng bộ từ mục Nước uống',
          },
          prev.transactionCategories
        );

        let nextTransactions = prev.transactions;
        if (action.kind === 'create') {
          createdTx = {
            ...action.payload,
            id: generateId('tx'),
            created_at: nowIso,
            updated_at: nowIso,
          };
          nextTransactions = [...prev.transactions, createdTx];
        }

        return {
          ...prev,
          waterLogs: [...prev.waterLogs, created],
          transactions: nextTransactions,
        };
      });

      if (isUuid(created.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('water_logs').insert({
              id: created.id,
              user_id: uid,
              log_date: created.log_date,
              drink_type: created.drink_type,
              volume_ml: created.volume_ml,
              calories_kcal: created.calories_kcal,
              sugar_g: created.sugar_g,
              cost_amount: created.cost_amount,
              note: created.note,
              is_ai_estimated: created.is_ai_estimated,
              created_at: created.created_at,
            })
          );
          if (createdTx) {
            assertOk(
              await supabase.from('transactions').insert({
                id: createdTx.id,
                user_id: uid,
                type: createdTx.type,
                title: createdTx.title,
                amount: createdTx.amount,
                occurred_on: createdTx.occurred_on,
                category_id: toUuidOrNull(createdTx.category_id),
                note: createdTx.note,
                linked_event_id: null,
                linked_water_log_id: created.id,
              })
            );
          }
        });
      }

      return created;
    },
    [syncSupabase]
  );

  const deleteWaterLog = useCallback(
    (waterLogId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        waterLogs: prev.waterLogs.filter((w) => w.id !== waterLogId),
        transactions: prev.transactions.filter((tx) => tx.linked_water_log_id !== waterLogId),
      }));
      if (isUuid(waterLogId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('water_logs').delete().eq('id', waterLogId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const saveTransaction = useCallback(
    (
      input: Omit<Transaction, 'id' | 'created_at' | 'updated_at'> & { id?: string }
    ): Transaction => {
      const nowIso = new Date().toISOString();
      const id = input.id || generateId('tx');
      let saved!: Transaction;

      setSnapshot((prev) => {
        const existing = prev.transactions.find((t) => t.id === id);
        saved = {
          ...input,
          id,
          amount: Math.max(0, Math.round(Number(input.amount) || 0)),
          created_at: existing?.created_at ?? nowIso,
          updated_at: nowIso,
        };

        const nextTransactions = existing
          ? prev.transactions.map((t) => (t.id === id ? saved : t))
          : [...prev.transactions, saved];

        // Đồng bộ ngược về sự kiện Lịch hoặc Nước uống nếu là khoản chi liên kết
        let nextEvents = prev.events;
        if (saved.linked_event_id) {
          nextEvents = prev.events.map((ev) =>
            ev.id === saved.linked_event_id
              ? { ...ev, cost_amount: saved.amount, updated_at: nowIso }
              : ev
          );
        }

        let nextWater = prev.waterLogs;
        if (saved.linked_water_log_id) {
          nextWater = prev.waterLogs.map((w) =>
            w.id === saved.linked_water_log_id
              ? { ...w, cost_amount: saved.amount, log_date: saved.occurred_on }
              : w
          );
        }

        return {
          ...prev,
          transactions: nextTransactions,
          events: nextEvents,
          waterLogs: nextWater,
        };
      });

      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          const linkedEventId = toUuidOrNull(saved.linked_event_id);
          const linkedWaterId = toUuidOrNull(saved.linked_water_log_id);
          assertOk(
            await supabase.from('transactions').upsert({
              id: saved.id,
              user_id: uid,
              type: saved.type,
              title: saved.title,
              amount: saved.amount,
              occurred_on: saved.occurred_on,
              category_id: toUuidOrNull(saved.category_id),
              note: saved.note,
              linked_event_id: linkedEventId,
              linked_water_log_id: linkedWaterId,
            })
          );
          if (linkedEventId) {
            assertOk(
              await supabase
                .from('calendar_events')
                .update({ cost_amount: saved.amount, updated_at: nowIso })
                .eq('id', linkedEventId)
                .eq('user_id', uid)
            );
          }
          if (linkedWaterId) {
            assertOk(
              await supabase
                .from('water_logs')
                .update({ cost_amount: saved.amount, log_date: saved.occurred_on })
                .eq('id', linkedWaterId)
                .eq('user_id', uid)
            );
          }
        });
      }

      return saved;
    },
    [syncSupabase]
  );

  const deleteTransaction = useCallback(
    (txId: string) => {
      let linkedEventId: string | null = null;
      let linkedWaterId: string | null = null;
      setSnapshot((prev) => {
        const target = prev.transactions.find((t) => t.id === txId);
        linkedEventId = toUuidOrNull(target?.linked_event_id);
        linkedWaterId = toUuidOrNull(target?.linked_water_log_id);
        return {
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== txId),
          events: target?.linked_event_id
            ? prev.events.map((ev) =>
                ev.id === target.linked_event_id ? { ...ev, cost_amount: 0 } : ev
              )
            : prev.events,
          waterLogs: target?.linked_water_log_id
            ? prev.waterLogs.map((w) =>
                w.id === target.linked_water_log_id ? { ...w, cost_amount: 0 } : w
              )
            : prev.waterLogs,
        };
      });
      if (isUuid(txId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('transactions').delete().eq('id', txId).eq('user_id', uid));
          if (linkedEventId) {
            assertOk(
              await supabase
                .from('calendar_events')
                .update({ cost_amount: 0 })
                .eq('id', linkedEventId)
                .eq('user_id', uid)
            );
          }
          if (linkedWaterId) {
            assertOk(
              await supabase
                .from('water_logs')
                .update({ cost_amount: 0 })
                .eq('id', linkedWaterId)
                .eq('user_id', uid)
            );
          }
        });
      }
    },
    [syncSupabase]
  );

  const addTransactionCategory = useCallback(
    (input: Omit<TransactionCategory, 'id'>): TransactionCategory => {
      const created: TransactionCategory = { ...input, id: generateId('fcat') };
      setSnapshot((prev) => ({
        ...prev,
        transactionCategories: [...prev.transactionCategories, created],
      }));
      if (isUuid(created.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('transaction_categories').upsert({
              id: created.id,
              user_id: uid,
              slug: created.slug,
              name: created.name,
              type: created.type,
              color: created.color,
            })
          );
        });
      }
      return created;
    },
    [syncSupabase]
  );

  const deleteTransactionCategory = useCallback(
    (catId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        transactionCategories: prev.transactionCategories.filter((c) => c.id !== catId),
        transactions: prev.transactions.map((tx) =>
          tx.category_id === catId ? { ...tx, category_id: null } : tx
        ),
      }));
      if (isUuid(catId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('transaction_categories').delete().eq('id', catId).eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const saveTask = useCallback(
    (input: Omit<Task, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Task => {
      const nowIso = new Date().toISOString();
      const id = input.id || generateId('task');
      let saved!: Task;

      setSnapshot((prev) => {
        const existing = prev.tasks.find((t) => t.id === id);
        const completedAt =
          input.status === 'done' ? input.completed_at ?? existing?.completed_at ?? nowIso : null;
        saved = {
          ...input,
          id,
          completed_at: completedAt,
          created_at: existing?.created_at ?? nowIso,
          updated_at: nowIso,
        };
        return {
          ...prev,
          tasks: existing
            ? prev.tasks.map((t) => (t.id === id ? saved : t))
            : [saved, ...prev.tasks],
        };
      });

      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('tasks').upsert({
              id: saved.id,
              user_id: uid,
              title: saved.title,
              description: saved.description,
              category_id: toUuidOrNull(saved.category_id),
              priority: saved.priority,
              status: saved.status,
              sort_order: saved.sort_order ?? null,
              start_date: saved.start_date || null,
              due_date: saved.due_date || null,
              scheduled_date: saved.scheduled_date || null,
              remind_at: saved.remind_at || null,
              course_id: toUuidOrNull(saved.course_id),
              deadline_id: toUuidOrNull(saved.deadline_id),
              milestone_id: toUuidOrNull(saved.milestone_id),
              completed_at: saved.completed_at || null,
            })
          );
        });
      }

      return saved;
    },
    [syncSupabase]
  );

  const toggleTaskDone = useCallback(
    (taskId: string) => {
      const nowIso = new Date().toISOString();
      let nextStatus: Task['status'] | null = null;
      let nextCompletedAt: string | null = null;
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          nextStatus = t.status === 'done' ? 'todo' : 'done';
          nextCompletedAt = t.status === 'done' ? null : nowIso;
          return {
            ...t,
            status: nextStatus,
            completed_at: nextCompletedAt,
            updated_at: nowIso,
          };
        }),
      }));
      if (isUuid(taskId)) {
        void syncSupabase(async (supabase, uid) => {
          if (!nextStatus) return;
          assertOk(
            await supabase
              .from('tasks')
              .update({
                status: nextStatus,
                completed_at: nextCompletedAt,
                updated_at: nowIso,
              })
              .eq('id', taskId)
              .eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
        events: prev.events.map((ev) => ({
          ...ev,
          linked_task_ids: ev.linked_task_ids?.filter((id) => id !== taskId),
        })),
      }));
      if (isUuid(taskId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('tasks').delete().eq('id', taskId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const addTaskCategory = useCallback(
    (input: Omit<TaskCategory, 'id' | 'is_system'>): TaskCategory => {
      const created: TaskCategory = { ...input, id: generateId('tcat'), is_system: false };
      setSnapshot((prev) => ({
        ...prev,
        taskCategories: [...prev.taskCategories, created],
      }));
      if (isUuid(created.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('task_categories').upsert({
              id: created.id,
              user_id: uid,
              slug: created.slug,
              name: created.name,
              color: created.color,
              is_system: created.is_system,
            })
          );
        });
      }
      return created;
    },
    [syncSupabase]
  );

  const deleteTaskCategory = useCallback(
    (catId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        taskCategories: prev.taskCategories.filter((c) => c.id !== catId || c.is_system),
        tasks: prev.tasks.map((t) => (t.category_id === catId ? { ...t, category_id: null } : t)),
      }));
      if (isUuid(catId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('task_categories').delete().eq('id', catId).eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const reorderTasks = useCallback(
    (orderedTaskIds: string[]) => {
      const orderMap = new Map<string, number>();
      orderedTaskIds.forEach((id, idx) => orderMap.set(id, idx));
      setSnapshot((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          orderMap.has(t.id) ? { ...t, sort_order: orderMap.get(t.id) } : t
        ),
      }));
      const uuidEntries = orderedTaskIds
        .map((id, idx) => ({ id, idx }))
        .filter((item) => isUuid(item.id));
      if (uuidEntries.length > 0) {
        void syncSupabase(async (supabase, uid) => {
          const results = await Promise.all(
            uuidEntries.map(({ id, idx }) =>
              supabase
                .from('tasks')
                .update({ sort_order: idx })
                .eq('id', id)
                .eq('user_id', uid)
            )
          );
          for (const res of results) assertOk(res);
        });
      }
    },
    [syncSupabase]
  );

  const saveHabit = useCallback(
    (input: Omit<Habit, 'id' | 'created_at'> & { id?: string }): Habit => {
      const nowIso = new Date().toISOString();
      const id = input.id || generateId('habit');
      let saved!: Habit;
      setSnapshot((prev) => {
        const existing = prev.habits.find((h) => h.id === id);
        saved = {
          ...input,
          id,
          weekly_target: Math.max(1, Math.min(7, Math.round(input.weekly_target) || 7)),
          created_at: existing?.created_at ?? nowIso,
        };
        return {
          ...prev,
          habits: existing
            ? prev.habits.map((h) => (h.id === id ? saved : h))
            : [...prev.habits, saved],
        };
      });
      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('habits').upsert({
              id: saved.id,
              user_id: uid,
              name: saved.name,
              icon: saved.icon,
              color: saved.color,
              weekly_target: saved.weekly_target,
              linked_source: saved.linked_source ?? null,
              created_at: saved.created_at,
            })
          );
        });
      }
      return saved;
    },
    [syncSupabase]
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
        habitLogs: prev.habitLogs.filter((l) => l.habit_id !== habitId),
      }));
      if (isUuid(habitId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('habits').delete().eq('id', habitId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const toggleHabitLog = useCallback(
    (habitId: string, dateStr: string, nextCompleted: boolean) => {
      setSnapshot((prev) => {
        const existing = prev.habitLogs.find(
          (l) => l.habit_id === habitId && l.log_date === dateStr
        );
        const nextLogs = existing
          ? prev.habitLogs.map((l) =>
              l.id === existing.id ? { ...l, completed: nextCompleted } : l
            )
          : [
              ...prev.habitLogs,
              {
                id: generateId('hlog'),
                habit_id: habitId,
                log_date: dateStr,
                completed: nextCompleted,
              },
            ];
        return {
          ...prev,
          habitLogs: nextLogs,
        };
      });
      if (isUuid(habitId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('habit_logs').upsert(
              {
                user_id: uid,
                habit_id: habitId,
                log_date: dateStr,
                completed: nextCompleted,
              },
              { onConflict: 'habit_id,log_date' }
            )
          );
        });
      }
    },
    [syncSupabase]
  );

  const setPageBackground = useCallback(
    (pathname: string, background: PageBackground | null) => {
      setSnapshot((prev) => {
        const next = { ...prev.pageBackgrounds };
        if (background === null) {
          delete next[pathname];
        } else {
          next[pathname] = background;
        }
        return { ...prev, pageBackgrounds: next };
      });
      void syncSupabase(async (supabase, uid) => {
        if (background === null) {
          assertOk(
            await supabase
              .from('page_backgrounds')
              .delete()
              .eq('user_id', uid)
              .eq('pathname', pathname)
          );
          return;
        }
        assertOk(
          await supabase.from('page_backgrounds').upsert(
            {
              user_id: uid,
              pathname,
              kind: background.kind,
              value: background.value,
              overlay_opacity: background.overlayOpacity,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,pathname' }
          )
        );
      });
    },
    [syncSupabase]
  );

  const addCustomEventType = useCallback(
    (input: Omit<CustomEventType, 'id'>): CustomEventType => {
      const slug = input.label
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const id = `custom_${slug || 'type'}_${Date.now().toString(36).slice(-4)}`;
      const created: CustomEventType = {
        id,
        label: input.label.trim(),
        color: input.color || '#6366f1',
        defaultMinutes: Math.max(5, Math.min(1440, Math.round(input.defaultMinutes) || 60)),
        hasCost: Boolean(input.hasCost),
      };
      setSnapshot((prev) => ({
        ...prev,
        customEventTypes: [...prev.customEventTypes, created],
      }));
      void syncSupabase(async (supabase, uid) => {
        assertOk(
          await supabase.from('custom_event_types').upsert({
            id: created.id,
            user_id: uid,
            label: created.label,
            color: created.color,
            default_minutes: created.defaultMinutes,
            has_cost: created.hasCost,
          })
        );
      });
      return created;
    },
    [syncSupabase]
  );

  const deleteCustomEventType = useCallback(
    (id: string) => {
      setSnapshot((prev) => ({
        ...prev,
        customEventTypes: prev.customEventTypes.filter((c) => c.id !== id),
      }));
      void syncSupabase(async (supabase, uid) => {
        assertOk(
          await supabase.from('custom_event_types').delete().eq('id', id).eq('user_id', uid)
        );
      });
    },
    [syncSupabase]
  );

  const setEventTypeColor = useCallback(
    (eventType: string, color: string | null) => {
      setSnapshot((prev) => {
        const nextColors = { ...(prev.profile.event_type_colors ?? {}) };
        if (!color) delete nextColors[eventType];
        else nextColors[eventType] = color;
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase
              .from('profiles')
              .update({ event_type_colors: nextColors })
              .eq('id', uid)
          );
        });
        return {
          ...prev,
          profile: {
            ...prev.profile,
            event_type_colors: nextColors,
          },
        };
      });
    },
    [syncSupabase]
  );

  const setEventTypeOrder = useCallback(
    (orderedIds: string[]) => {
      const cleanOrder = Array.from(new Set(orderedIds.filter((id) => typeof id === 'string' && id)));
      setSnapshot((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          event_type_order: cleanOrder,
        },
      }));
      void syncSupabase(async (supabase, uid) => {
        assertOk(
          await supabase
            .from('profiles')
            .update({ event_type_order: cleanOrder })
            .eq('id', uid)
        );
      });
    },
    [syncSupabase]
  );

  const saveCourse = useCallback(
    (input: Omit<Course, 'id'> & { id?: string }): Course => {
      const id = input.id || generateId('course');
      const saved: Course = { ...input, id };
      setSnapshot((prev) => {
        const exists = prev.courses.some((c) => c.id === id);
        return {
          ...prev,
          courses: exists ? prev.courses.map((c) => (c.id === id ? saved : c)) : [...prev.courses, saved],
        };
      });
      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('courses').upsert({
              id: saved.id,
              user_id: uid,
              code: saved.code,
              name: saved.name,
              semester: saved.semester,
              status: saved.status,
              color: saved.color,
              credits: saved.credits,
            })
          );
        });
      }
      return saved;
    },
    [syncSupabase]
  );

  const deleteCourse = useCallback(
    (courseId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        courses: prev.courses.filter((c) => c.id !== courseId),
        deadlines: prev.deadlines.filter((d) => d.course_id !== courseId),
        tasks: prev.tasks.map((t) =>
          t.course_id === courseId ? { ...t, course_id: null, deadline_id: null } : t
        ),
      }));
      if (isUuid(courseId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('courses').delete().eq('id', courseId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const saveDeadline = useCallback(
    (input: Omit<CourseDeadline, 'id'> & { id?: string }): CourseDeadline => {
      const id = input.id || generateId('dl');
      const saved: CourseDeadline = { ...input, id };
      setSnapshot((prev) => {
        const exists = prev.deadlines.some((d) => d.id === id);
        return {
          ...prev,
          deadlines: exists
            ? prev.deadlines.map((d) => (d.id === id ? saved : d))
            : [...prev.deadlines, saved],
        };
      });
      if (isUuid(saved.id) && isUuid(saved.course_id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('course_deadlines').upsert({
              id: saved.id,
              user_id: uid,
              course_id: saved.course_id,
              title: saved.title,
              kind: saved.kind,
              start_date: saved.start_date || null,
              due_date: saved.due_date,
              notes: saved.notes,
              completed: saved.completed,
            })
          );
        });
      }
      return saved;
    },
    [syncSupabase]
  );

  const toggleDeadlineDone = useCallback(
    (deadlineId: string) => {
      let nextCompleted: boolean | null = null;
      setSnapshot((prev) => ({
        ...prev,
        deadlines: prev.deadlines.map((d) => {
          if (d.id !== deadlineId) return d;
          nextCompleted = !d.completed;
          return { ...d, completed: nextCompleted };
        }),
      }));
      if (isUuid(deadlineId)) {
        void syncSupabase(async (supabase, uid) => {
          if (nextCompleted === null) return;
          assertOk(
            await supabase
              .from('course_deadlines')
              .update({ completed: nextCompleted })
              .eq('id', deadlineId)
              .eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const deleteDeadline = useCallback(
    (deadlineId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        deadlines: prev.deadlines.filter((d) => d.id !== deadlineId),
        tasks: prev.tasks.map((t) => (t.deadline_id === deadlineId ? { ...t, deadline_id: null } : t)),
      }));
      if (isUuid(deadlineId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('course_deadlines').delete().eq('id', deadlineId).eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const saveGoal = useCallback(
    (input: Omit<Goal12W, 'id'> & { id?: string }): Goal12W => {
      const id = input.id || generateId('goal');
      const saved: Goal12W = { ...input, id };
      setSnapshot((prev) => {
        const exists = prev.goals.some((g) => g.id === id);
        return {
          ...prev,
          goals: exists ? prev.goals.map((g) => (g.id === id ? saved : g)) : [...prev.goals, saved],
        };
      });
      if (isUuid(saved.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('goals_12w').upsert({
              id: saved.id,
              user_id: uid,
              title: saved.title,
              description: saved.description,
              cycle_name: saved.cycle_name,
              cycle_start_date: saved.cycle_start_date,
              cycle_end_date: saved.cycle_end_date,
              color: saved.color,
            })
          );
        });
      }
      return saved;
    },
    [syncSupabase]
  );

  const deleteGoal = useCallback(
    (goalId: string) => {
      setSnapshot((prev) => {
        const removedMilestoneIds = new Set(
          prev.milestones.filter((m) => m.goal_id === goalId).map((m) => m.id)
        );
        return {
          ...prev,
          goals: prev.goals.filter((g) => g.id !== goalId),
          milestones: prev.milestones.filter((m) => m.goal_id !== goalId),
          tasks: prev.tasks.map((t) =>
            t.milestone_id && removedMilestoneIds.has(t.milestone_id)
              ? { ...t, milestone_id: null }
              : t
          ),
        };
      });
      if (isUuid(goalId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(await supabase.from('goals_12w').delete().eq('id', goalId).eq('user_id', uid));
        });
      }
    },
    [syncSupabase]
  );

  const saveMilestone = useCallback(
    (input: Omit<GoalMilestone, 'id'> & { id?: string }): GoalMilestone => {
      const id = input.id || generateId('ms');
      const saved: GoalMilestone = { ...input, id };
      setSnapshot((prev) => {
        const exists = prev.milestones.some((m) => m.id === id);
        return {
          ...prev,
          milestones: exists
            ? prev.milestones.map((m) => (m.id === id ? saved : m))
            : [...prev.milestones, saved],
        };
      });
      if (isUuid(saved.id) && isUuid(saved.goal_id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('goal_milestones').upsert({
              id: saved.id,
              user_id: uid,
              goal_id: saved.goal_id,
              title: saved.title,
              week_number: saved.week_number ?? null,
              sort_order: saved.sort_order,
            })
          );
        });
      }
      return saved;
    },
    [syncSupabase]
  );

  const deleteMilestone = useCallback(
    (milestoneId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        milestones: prev.milestones.filter((m) => m.id !== milestoneId),
        tasks: prev.tasks.map((t) =>
          t.milestone_id === milestoneId ? { ...t, milestone_id: null } : t
        ),
      }));
      if (isUuid(milestoneId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('goal_milestones').delete().eq('id', milestoneId).eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const recordPomodoroSession = useCallback(
    (
      input: Omit<PomodoroSession, 'id' | 'event_id'> & { event_id?: string | null }
    ): PomodoroSession => {
      const nowIso = new Date().toISOString();
      const sessionId = generateId('pomo');
      let result!: PomodoroSession;
      let syncedEvent: CalendarEvent | null = null;

      setSnapshot((prev) => {
        const startMs = new Date(input.started_at).getTime();
        const endMs = new Date(input.ended_at).getTime();

        // Tìm khối "Thời gian tự học" đang bao phủ hoặc gần sát để ghép tự động
        let targetEvent =
          input.event_id
            ? prev.events.find((e) => e.id === input.event_id)
            : prev.events.find(
                (e) =>
                  e.event_type === 'self_study' &&
                  new Date(e.start_at).getTime() <= endMs + 15 * 60_000 &&
                  new Date(e.end_at).getTime() >= startMs - 15 * 60_000
              );

        let nextEvents = prev.events;
        if (!targetEvent) {
          const course = prev.courses.find((c) => c.id === input.course_id);
          targetEvent = {
            id: generateId('ev'),
            title: course ? `Tự học: ${course.name}` : 'Thời gian tự học (Pomodoro)',
            event_type: 'self_study',
            start_at: input.started_at,
            end_at:
              endMs > startMs
                ? input.ended_at
                : new Date(startMs + input.focus_minutes * 60_000).toISOString(),
            journal_note: `Hoàn thành 1 phiên Pomodoro (${input.focus_minutes} phút).`,
            cost_amount: 0,
            course_id: input.course_id || null,
            linked_task_ids: input.task_ids,
            created_at: nowIso,
            updated_at: nowIso,
          };
          nextEvents = [...prev.events, targetEvent];
        } else {
          const mergedTasks = Array.from(
            new Set([...(targetEvent.linked_task_ids ?? []), ...input.task_ids])
          );
          targetEvent = {
            ...targetEvent,
            linked_task_ids: mergedTasks,
            updated_at: nowIso,
          };
          nextEvents = prev.events.map((e) =>
            e.id === targetEvent!.id ? targetEvent! : e
          );
        }
        syncedEvent = targetEvent;

        result = {
          ...input,
          id: sessionId,
          event_id: targetEvent.id,
        };

        return {
          ...prev,
          events: nextEvents,
          pomodoroSessions: [result, ...prev.pomodoroSessions],
        };
      });

      if (syncedEvent && isUuid(result.id)) {
        const evToSave = syncedEvent as CalendarEvent;
        void syncSupabase(async (supabase, uid) => {
          if (isUuid(evToSave.id)) {
            assertOk(
              await supabase.from('calendar_events').upsert({
                id: evToSave.id,
                user_id: uid,
                title: evToSave.title,
                event_type: evToSave.event_type,
                start_at: evToSave.start_at,
                end_at: evToSave.end_at,
                journal_note: evToSave.journal_note,
                cost_amount: evToSave.cost_amount,
                icon: evToSave.icon ?? null,
                color: evToSave.color ?? null,
                reminders: evToSave.reminders ?? [],
                course_id: toUuidOrNull(evToSave.course_id),
                metadata: buildEventMetadata(evToSave),
              })
            );
          }
          assertOk(
            await supabase.from('pomodoro_sessions').insert({
              id: result.id,
              user_id: uid,
              event_id: toUuidOrNull(result.event_id),
              course_id: toUuidOrNull(result.course_id),
              task_ids: result.task_ids.filter(isUuid),
              focus_minutes: result.focus_minutes,
              started_at: result.started_at,
              ended_at: result.ended_at,
              label: result.label,
            })
          );
        });
      }

      return result;
    },
    [syncSupabase]
  );

  const addMeditationTrack = useCallback(
    (input: Omit<MeditationTrack, 'id' | 'created_at'>): MeditationTrack => {
      const created: MeditationTrack = {
        ...input,
        id: generateId('track'),
        created_at: new Date().toISOString(),
      };
      setSnapshot((prev) => ({
        ...prev,
        meditationTracks: [created, ...prev.meditationTracks],
      }));
      if (isUuid(created.id)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('meditation_tracks').insert({
              id: created.id,
              user_id: uid,
              title: created.title,
              platform: created.platform,
              url: created.url,
              created_at: created.created_at,
            })
          );
        });
      }
      return created;
    },
    [syncSupabase]
  );

  const deleteMeditationTrack = useCallback(
    (trackId: string) => {
      setSnapshot((prev) => ({
        ...prev,
        meditationTracks: prev.meditationTracks.filter((t) => t.id !== trackId),
      }));
      if (isUuid(trackId)) {
        void syncSupabase(async (supabase, uid) => {
          assertOk(
            await supabase.from('meditation_tracks').delete().eq('id', trackId).eq('user_id', uid)
          );
        });
      }
    },
    [syncSupabase]
  );

  const updateConnection = useCallback(
    (provider: ExternalProvider, patch: Partial<ExternalConnection>) => {
      setSnapshot((prev) => ({
        ...prev,
        connections: prev.connections.map((c) =>
          c.provider === provider ? { ...c, ...patch } : c
        ),
      }));
    },
    []
  );

  const importExternalWorkouts = useCallback((incoming: CalendarEvent[]): number => {
    let added = 0;
    setSnapshot((prev) => {
      const existingExtIds = new Set(
        prev.events
          .filter((e) => e.external_source && e.external_id)
          .map((e) => `${e.external_source}:${e.external_id}`)
      );
      const uniqueNew = incoming.filter((ev) => {
        const key = `${ev.external_source}:${ev.external_id}`;
        if (existingExtIds.has(key)) return false;
        existingExtIds.add(key);
        return true;
      });
      added = uniqueNew.length;
      if (added === 0) return prev;
      return {
        ...prev,
        events: [...prev.events, ...uniqueNew],
      };
    });
    return added;
  }, []);

  const resetToSampleData = useCallback(() => {
    const seeded = createSeedSnapshot();
    setSnapshot(seeded);
    pushToast('Đã khôi phục dữ liệu mẫu tiếng Việt.', 'success');
  }, [pushToast]);

  const clearAllData = useCallback(() => {
    setSnapshot((prev) => emptySnapshot(prev.profile));
    pushToast('Đã xóa dữ liệu mẫu. Bạn có thể bắt đầu nhập dữ liệu thật.', 'info');
  }, [pushToast]);

  const signOut = useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
      window.location.href = '/login';
    }
  }, []);

  return (
    <AppDataContext.Provider
      value={{
        ...snapshot,
        hydrated,
        storageMode,
        isSyncing,
        userEmail,
        syncNow,
        toasts,
        activeReminders,
        activeEventReminders,
        pushToast,
        dismissToast,
        dismissReminder,
        dismissEventReminder,
        updateProfile,
        saveEvent,
        deleteEvent,
        addWaterLog,
        deleteWaterLog,
        saveTransaction,
        deleteTransaction,
        addTransactionCategory,
        deleteTransactionCategory,
        saveTask,
        toggleTaskDone,
        deleteTask,
        addTaskCategory,
        deleteTaskCategory,
        reorderTasks,
        saveHabit,
        deleteHabit,
        toggleHabitLog,
        setPageBackground,
        addCustomEventType,
        deleteCustomEventType,
        setEventTypeColor,
        setEventTypeOrder,
        saveCourse,
        deleteCourse,
        saveDeadline,
        toggleDeadlineDone,
        deleteDeadline,
        saveGoal,
        deleteGoal,
        saveMilestone,
        deleteMilestone,
        recordPomodoroSession,
        addMeditationTrack,
        deleteMeditationTrack,
        updateConnection,
        resetToSampleData,
        clearAllData,
        signOut,
        importExternalWorkouts,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData phải được sử dụng bên trong AppDataProvider');
  }
  return ctx;
}
