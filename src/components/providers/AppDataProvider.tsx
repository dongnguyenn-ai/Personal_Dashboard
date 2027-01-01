'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AppSnapshot,
  CalendarEvent,
  Course,
  CourseDeadline,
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
  buildSupabaseDefaultHabits,
  isUuid,
  mapPageBackgroundRowsToRecord,
  normalizeCalendarEventRow,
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
  userEmail: string | null;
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
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<AppSnapshot>(() => createSeedSnapshot());
  const [hydrated, setHydrated] = useState(false);
  const [storageMode, setStorageMode] = useState<'local' | 'supabase'>('local');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dismissedReminderIds, setDismissedReminderIds] = useState<Set<string>>(new Set());
  const [dismissedEventReminderKeys, setDismissedEventReminderKeys] = useState<Set<string>>(
    new Set()
  );
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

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

  // Khởi nạp dữ liệu từ localStorage (và kiểm tra Supabase nếu đã cấu hình)
  useEffect(() => {
    const configured = isSupabaseConfigured();
    setStorageMode(configured ? 'supabase' : 'local');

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
          }));
        }
      }
    } catch {
      // Bỏ qua nếu dữ liệu cục bộ bị hỏng, giữ nguyên seed
    }

    if (configured) {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        supabase.auth.getUser().then(async ({ data }) => {
          if (!data.user) return;
          setUserEmail(data.user.email ?? null);
          const uid = data.user.id;
          // Nạp dữ liệu từ Supabase (kèm fallback an toàn nếu chưa chạy migration 0005)
          const [
            profRes,
            evRes,
            waterRes,
            txRes,
            taskRes,
            courseRes,
            habitsRes,
            habitLogsRes,
            bgRes,
          ] = await Promise.all([
            supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
            supabase.from('calendar_events').select('*').eq('user_id', uid),
            supabase.from('water_logs').select('*').eq('user_id', uid),
            supabase.from('transactions').select('*').eq('user_id', uid),
            supabase.from('tasks').select('*').eq('user_id', uid),
            supabase.from('courses').select('*').eq('user_id', uid),
            supabase
              .from('habits')
              .select('*')
              .eq('user_id', uid)
              .order('created_at', { ascending: true }),
            supabase.from('habit_logs').select('*').eq('user_id', uid),
            supabase.from('page_backgrounds').select('*').eq('user_id', uid),
          ]);
          if (profRes.data) {
            let loadedHabits: Habit[] | undefined;
            if (!habitsRes.error && Array.isArray(habitsRes.data)) {
              if (habitsRes.data.length === 0) {
                loadedHabits = buildSupabaseDefaultHabits(() => generateId('habit'));
                await supabase.from('habits').upsert(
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

            setSnapshot((prev) => ({
              ...prev,
              isSampleData: false,
              profile: {
                ...prev.profile,
                ...profRes.data,
              },
              events: Array.isArray(evRes.data)
                ? (evRes.data as CalendarEvent[]).map(normalizeCalendarEventRow)
                : prev.events,
              waterLogs: (waterRes.data as WaterLog[]) ?? prev.waterLogs,
              transactions: (txRes.data as Transaction[]) ?? prev.transactions,
              tasks: (taskRes.data as Task[]) ?? prev.tasks,
              courses: (courseRes.data as Course[]) ?? prev.courses,
              habits: loadedHabits ?? prev.habits,
              habitLogs: loadedHabitLogs ?? prev.habitLogs,
              pageBackgrounds: loadedBackgrounds ?? prev.pageBackgrounds,
            }));
          }
        });
      }
    }

    setHydrated(true);

    // Đăng ký Service Worker hỗ trợ cài PWA & thông báo đẩy
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  // Lưu tự động vào localStorage mỗi khi thay đổi
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      pushToast('Bộ nhớ trình duyệt đã đầy, hãy giảm bớt ảnh lớn.', 'error');
    }
  }, [snapshot, hydrated, pushToast]);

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
          new Notification('Nhắc việc — Nhịp Sống', {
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
          new Notification('Nhắc lịch — Nhịp Sống', {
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

  // Đồng bộ nền sang Supabase (nếu đã đăng nhập)
  const syncSupabase = useCallback(
    async (task: (supabase: NonNullable<ReturnType<typeof createSupabaseBrowserClient>>, userId: string) => Promise<void>) => {
      if (!isSupabaseConfigured()) return;
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      try {
        await task(supabase, data.user.id);
      } catch {
        // Không làm treo giao diện người dùng nếu mạng tạm chập chờn
      }
    },
    []
  );

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      setSnapshot((prev) => ({
        ...prev,
        profile: { ...prev.profile, ...patch },
      }));
      void syncSupabase(async (supabase, uid) => {
        await supabase.from('profiles').update(patch).eq('id', uid);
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

        let nextTransactions = prev.transactions;
        if (action.kind === 'create') {
          nextTransactions = [
            ...prev.transactions,
            {
              ...action.payload,
              id: generateId('tx'),
              created_at: nowIso,
              updated_at: nowIso,
            },
          ];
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

      void syncSupabase(async (supabase, uid) => {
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
          course_id: saved.course_id || null,
          external_source: saved.external_source || null,
          external_id: saved.external_id || null,
        });
      });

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
      void syncSupabase(async (supabase, uid) => {
        await supabase.from('calendar_events').delete().eq('id', eventId).eq('user_id', uid);
      });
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

        const nextTransactions =
          action.kind === 'create'
            ? [
                ...prev.transactions,
                {
                  ...action.payload,
                  id: generateId('tx'),
                  created_at: nowIso,
                  updated_at: nowIso,
                },
              ]
            : prev.transactions;

        return {
          ...prev,
          waterLogs: [...prev.waterLogs, created],
          transactions: nextTransactions,
        };
      });

      void syncSupabase(async (supabase, uid) => {
        await supabase.from('water_logs').insert({ ...created, user_id: uid });
      });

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
      void syncSupabase(async (supabase, uid) => {
        await supabase.from('water_logs').delete().eq('id', waterLogId).eq('user_id', uid);
      });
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

      void syncSupabase(async (supabase, uid) => {
        await supabase.from('transactions').upsert({
          id: saved.id,
          user_id: uid,
          type: saved.type,
          title: saved.title,
          amount: saved.amount,
          occurred_on: saved.occurred_on,
          category_id: saved.category_id,
          note: saved.note,
          linked_event_id: saved.linked_event_id || null,
          linked_water_log_id: saved.linked_water_log_id || null,
        });
      });

      return saved;
    },
    [syncSupabase]
  );

  const deleteTransaction = useCallback(
    (txId: string) => {
      setSnapshot((prev) => {
        const target = prev.transactions.find((t) => t.id === txId);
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
      void syncSupabase(async (supabase, uid) => {
        await supabase.from('transactions').delete().eq('id', txId).eq('user_id', uid);
      });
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
      return created;
    },
    []
  );

  const deleteTransactionCategory = useCallback((catId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      transactionCategories: prev.transactionCategories.filter((c) => c.id !== catId),
      transactions: prev.transactions.map((tx) =>
        tx.category_id === catId ? { ...tx, category_id: null } : tx
      ),
    }));
  }, []);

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

      void syncSupabase(async (supabase, uid) => {
        await supabase.from('tasks').upsert({
          id: saved.id,
          user_id: uid,
          title: saved.title,
          description: saved.description,
          category_id: saved.category_id || null,
          priority: saved.priority,
          status: saved.status,
          sort_order: saved.sort_order ?? null,
          start_date: saved.start_date || null,
          due_date: saved.due_date || null,
          scheduled_date: saved.scheduled_date || null,
          remind_at: saved.remind_at || null,
          course_id: saved.course_id || null,
          deadline_id: saved.deadline_id || null,
          milestone_id: saved.milestone_id || null,
          completed_at: saved.completed_at || null,
        });
      });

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
          await supabase
            .from('tasks')
            .update({
              status: nextStatus,
              completed_at: nextCompletedAt,
              updated_at: nowIso,
            })
            .eq('id', taskId)
            .eq('user_id', uid);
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
      void syncSupabase(async (supabase, uid) => {
        await supabase.from('tasks').delete().eq('id', taskId).eq('user_id', uid);
      });
    },
    [syncSupabase]
  );

  const addTaskCategory = useCallback((input: Omit<TaskCategory, 'id' | 'is_system'>): TaskCategory => {
    const created: TaskCategory = { ...input, id: generateId('tcat'), is_system: false };
    setSnapshot((prev) => ({
      ...prev,
      taskCategories: [...prev.taskCategories, created],
    }));
    return created;
  }, []);

  const deleteTaskCategory = useCallback((catId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      taskCategories: prev.taskCategories.filter((c) => c.id !== catId || c.is_system),
      tasks: prev.tasks.map((t) => (t.category_id === catId ? { ...t, category_id: null } : t)),
    }));
  }, []);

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
          await Promise.all(
            uuidEntries.map(({ id, idx }) =>
              supabase
                .from('tasks')
                .update({ sort_order: idx })
                .eq('id', id)
                .eq('user_id', uid)
            )
          );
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
          await supabase.from('habits').upsert({
            id: saved.id,
            user_id: uid,
            name: saved.name,
            icon: saved.icon,
            color: saved.color,
            weekly_target: saved.weekly_target,
            linked_source: saved.linked_source ?? null,
            created_at: saved.created_at,
          });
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
          await supabase.from('habits').delete().eq('id', habitId).eq('user_id', uid);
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
          await supabase.from('habit_logs').upsert(
            {
              user_id: uid,
              habit_id: habitId,
              log_date: dateStr,
              completed: nextCompleted,
            },
            { onConflict: 'habit_id,log_date' }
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
          await supabase
            .from('page_backgrounds')
            .delete()
            .eq('user_id', uid)
            .eq('pathname', pathname);
          return;
        }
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
        );
      });
    },
    [syncSupabase]
  );

  const saveCourse = useCallback((input: Omit<Course, 'id'> & { id?: string }): Course => {
    const id = input.id || generateId('course');
    const saved: Course = { ...input, id };
    setSnapshot((prev) => {
      const exists = prev.courses.some((c) => c.id === id);
      return {
        ...prev,
        courses: exists ? prev.courses.map((c) => (c.id === id ? saved : c)) : [...prev.courses, saved],
      };
    });
    return saved;
  }, []);

  const deleteCourse = useCallback((courseId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      deadlines: prev.deadlines.filter((d) => d.course_id !== courseId),
      tasks: prev.tasks.map((t) =>
        t.course_id === courseId ? { ...t, course_id: null, deadline_id: null } : t
      ),
    }));
  }, []);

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
      return saved;
    },
    []
  );

  const toggleDeadlineDone = useCallback((deadlineId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((d) =>
        d.id === deadlineId ? { ...d, completed: !d.completed } : d
      ),
    }));
  }, []);

  const deleteDeadline = useCallback((deadlineId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      deadlines: prev.deadlines.filter((d) => d.id !== deadlineId),
      tasks: prev.tasks.map((t) => (t.deadline_id === deadlineId ? { ...t, deadline_id: null } : t)),
    }));
  }, []);

  const saveGoal = useCallback((input: Omit<Goal12W, 'id'> & { id?: string }): Goal12W => {
    const id = input.id || generateId('goal');
    const saved: Goal12W = { ...input, id };
    setSnapshot((prev) => {
      const exists = prev.goals.some((g) => g.id === id);
      return {
        ...prev,
        goals: exists ? prev.goals.map((g) => (g.id === id ? saved : g)) : [...prev.goals, saved],
      };
    });
    return saved;
  }, []);

  const deleteGoal = useCallback((goalId: string) => {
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
  }, []);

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
      return saved;
    },
    []
  );

  const deleteMilestone = useCallback((milestoneId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      milestones: prev.milestones.filter((m) => m.id !== milestoneId),
      tasks: prev.tasks.map((t) =>
        t.milestone_id === milestoneId ? { ...t, milestone_id: null } : t
      ),
    }));
  }, []);

  const recordPomodoroSession = useCallback(
    (
      input: Omit<PomodoroSession, 'id' | 'event_id'> & { event_id?: string | null }
    ): PomodoroSession => {
      const nowIso = new Date().toISOString();
      const sessionId = generateId('pomo');
      let result!: PomodoroSession;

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
          nextEvents = prev.events.map((e) =>
            e.id === targetEvent!.id
              ? {
                  ...e,
                  linked_task_ids: mergedTasks,
                  updated_at: nowIso,
                }
              : e
          );
        }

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

      return result;
    },
    []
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
      return created;
    },
    []
  );

  const deleteMeditationTrack = useCallback((trackId: string) => {
    setSnapshot((prev) => ({
      ...prev,
      meditationTracks: prev.meditationTracks.filter((t) => t.id !== trackId),
    }));
  }, []);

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
        userEmail,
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
