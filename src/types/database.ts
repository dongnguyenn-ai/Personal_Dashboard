export type BuiltinEventType =
  | 'meditation'
  | 'workout'
  | 'meal'
  | 'fixed_schedule'
  | 'self_study'
  | 'sleep'
  | 'entertainment'
  | 'personal'
  | 'work'
  | 'social';

export type EventType = BuiltinEventType | (string & {});

export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface EventRecurrence {
  frequency: RecurrenceFrequency;
  interval?: number;
  unit?: 'day' | 'week' | 'month' | 'year';
  weekdays?: number[]; // 0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7
  endMode?: 'never' | 'until' | 'count';
  until?: string | null; // YYYY-MM-DD
  count?: number | null;
}

export interface CustomEventType {
  id: string;
  label: string;
  color: string;
  defaultMinutes: number;
  hasCost: boolean;
}

export type QuickAddType = EventType | 'water';

export type TaskPriority = 'urgent_important' | 'urgent' | 'important' | 'later';

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type TaskViewMode = 'all' | 'by_category' | 'overdue' | 'unscheduled' | 'stale';

export type TaskSortOption =
  | 'priority'
  | 'due_date_asc'
  | 'due_date_desc'
  | 'newest'
  | 'oldest'
  | 'title_asc'
  | 'manual';

export type HabitLinkedSource = 'water_goal' | 'meditation' | 'sleep_early' | null;

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  weekly_target: number; // 1..7 days/week
  linked_source?: HabitLinkedSource;
  created_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  log_date: string; // YYYY-MM-DD
  completed: boolean;
}

export interface PageBackground {
  kind: 'image' | 'gradient';
  value: string;
  overlayOpacity: number; // 0.35..0.9
}

export type CourseStatus = 'in_progress' | 'planned' | 'completed';

export type DeadlineKind = 'assignment' | 'exam';

export type SleepQuality = 'on_time_enough' | 'late_enough' | 'on_time_short' | 'late_short';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type WorkoutIntensity = 'low' | 'medium' | 'high';

export type TransactionType = 'income' | 'expense';

export type ExternalProvider = 'google_calendar' | 'strava' | 'notion';

export interface UserProfile {
  id: string;
  display_name: string;
  timezone: string;
  daily_water_goal_ml: number;
  daily_calorie_goal: number;
  daily_sugar_limit_g: number;
  target_bedtime: string; // HH:MM
  target_sleep_hours: number;
  stale_task_days: number;
  pomodoro_focus_minutes: number;
  pomodoro_short_break_minutes: number;
  pomodoro_long_break_minutes: number;
  event_type_colors?: Record<string, string>;
  event_type_order?: string[];
}

export interface MealDetails {
  meal_slot: MealSlot;
  dish_name: string;
  image_data_url?: string;
  image_path?: string;
  calories_kcal: number;
  carbs_g: number;
  protein_g: number;
  fat_g: number;
  sugar_g: number;
  ai_confidence_note?: string;
  ai_estimated: boolean;
  user_reviewed: boolean;
}

export interface WorkoutDetails {
  sport_name: string;
  image_data_url?: string;
  image_path?: string;
  external_url?: string;
  calories_burned: number;
  intensity: WorkoutIntensity;
  distance_km?: number;
  source_app: string;
}

export interface SleepDetails {
  wake_date: string; // YYYY-MM-DD
  quality_label: SleepQuality;
}

export interface CalendarEvent {
  id: string;
  title: string;
  event_type: EventType;
  start_at: string; // ISO string
  end_at: string; // ISO string
  journal_note: string;
  cost_amount: number;
  all_day?: boolean;
  location?: string;
  recurrence?: EventRecurrence | null;
  recurrence_master_id?: string; // chỉ dùng cho các lần lặp hiển thị trên lịch
  icon?: string | null;
  color?: string | null;
  reminders?: number[]; // số phút báo trước start_at (tùy ý số lượng)
  course_id?: string | null;
  linked_task_ids?: string[];
  external_source?: string | null;
  external_id?: string | null;
  meal?: MealDetails;
  workout?: WorkoutDetails;
  sleep?: SleepDetails;
  created_at: string;
  updated_at: string;
}

export interface WaterLog {
  id: string;
  log_date: string; // YYYY-MM-DD
  drink_type: string;
  volume_ml: number;
  calories_kcal: number;
  sugar_g: number;
  cost_amount: number;
  note: string;
  is_ai_estimated: boolean;
  created_at: string;
}

export interface TransactionCategory {
  id: string;
  slug: string;
  name: string;
  type: TransactionType;
  color: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  title: string;
  amount: number;
  occurred_on: string; // YYYY-MM-DD
  category_id: string | null;
  note: string;
  linked_event_id?: string | null;
  linked_water_log_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskCategory {
  id: string;
  slug: string;
  name: string;
  color: string;
  is_system: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  sort_order?: number;
  start_date?: string | null; // YYYY-MM-DD
  due_date?: string | null; // YYYY-MM-DD
  scheduled_date?: string | null; // YYYY-MM-DD
  remind_at?: string | null; // ISO string
  course_id?: string | null;
  deadline_id?: string | null;
  milestone_id?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  semester: string;
  status: CourseStatus;
  color: string;
  credits: number;
}

export interface CourseDeadline {
  id: string;
  course_id: string;
  title: string;
  kind: DeadlineKind;
  start_date?: string | null;
  due_date: string; // YYYY-MM-DD
  notes: string;
  completed: boolean;
}

export interface Goal12W {
  id: string;
  title: string;
  description: string;
  cycle_name: string;
  cycle_start_date: string; // YYYY-MM-DD
  cycle_end_date: string; // YYYY-MM-DD
  color: string;
}

export interface GoalMilestone {
  id: string;
  goal_id: string;
  title: string;
  week_number?: number | null;
  sort_order: number;
}

export interface PomodoroSession {
  id: string;
  event_id?: string | null;
  course_id?: string | null;
  task_ids: string[];
  focus_minutes: number;
  started_at: string; // ISO string
  ended_at: string; // ISO string
  label: string;
}

export interface MeditationTrack {
  id: string;
  title: string;
  platform: 'youtube' | 'spotify' | 'other';
  url: string;
  created_at: string;
}

export interface ExternalConnection {
  provider: ExternalProvider;
  status: 'connected' | 'disconnected' | 'error';
  external_account_label: string;
  last_synced_at?: string | null;
  note?: string;
}

export interface AppSnapshot {
  profile: UserProfile;
  events: CalendarEvent[];
  waterLogs: WaterLog[];
  transactionCategories: TransactionCategory[];
  transactions: Transaction[];
  taskCategories: TaskCategory[];
  tasks: Task[];
  courses: Course[];
  deadlines: CourseDeadline[];
  goals: Goal12W[];
  milestones: GoalMilestone[];
  pomodoroSessions: PomodoroSession[];
  meditationTracks: MeditationTrack[];
  connections: ExternalConnection[];
  habits: Habit[];
  habitLogs: HabitLog[];
  pageBackgrounds: Record<string, PageBackground>;
  customEventTypes: CustomEventType[];
  isSampleData?: boolean;
}
