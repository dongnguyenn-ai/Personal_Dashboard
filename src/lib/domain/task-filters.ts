import type { Task, TaskPriority, TaskSortOption, TaskViewMode } from '@/types/database';

export interface TaskFilterOptions {
  todayStr: string; // YYYY-MM-DD
  staleDays?: number;
  categoryId?: string | null;
  priorityFilter?: TaskPriority | 'all';
  showCompleted?: boolean;
  searchQuery?: string;
  sortBy?: TaskSortOption;
}

export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  urgent_important: 0,
  urgent: 1,
  important: 2,
  later: 3,
};

export const PRIORITY_META: Record<
  TaskPriority,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  urgent_important: {
    label: 'Quan trọng và gấp',
    shortLabel: 'QT & Gấp',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-900',
  },
  urgent: {
    label: 'Gấp',
    shortLabel: 'Gấp',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-900',
  },
  important: {
    label: 'Quan trọng',
    shortLabel: 'Quan trọng',
    badgeClass:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-900',
  },
  later: {
    label: 'Để sau',
    shortLabel: 'Để sau',
    badgeClass:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

function parseDayStartMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

/**
 * Kiểm tra một việc đã quá hạn cuối hay chưa (chỉ tính việc chưa hoàn thành).
 */
export function isTaskOverdue(task: Task, todayStr: string): boolean {
  if (task.status === 'done') return false;
  if (!task.due_date) return false;
  return task.due_date < todayStr;
}

/**
 * Kiểm tra một việc đang ở trạng thái chờ lên lịch (chưa có cả hạn cuối lẫn ngày dự định làm).
 */
export function isTaskUnscheduled(task: Task): boolean {
  if (task.status === 'done') return false;
  return !task.due_date && !task.scheduled_date;
}

/**
 * Kiểm tra một việc có bị tồn đọng lâu chưa đụng tới hay không.
 */
export function isTaskStale(task: Task, todayStr: string, staleDays = 14): boolean {
  if (task.status === 'done') return false;
  const referenceIso = task.updated_at || task.created_at;
  const refDateStr = referenceIso.slice(0, 10);
  const diffDays = (parseDayStartMs(todayStr) - parseDayStartMs(refDateStr)) / 86_400_000;
  return diffDays >= staleDays;
}

/**
 * Lọc và sắp xếp danh sách việc cần làm theo chế độ xem và ma trận 4 mức ưu tiên.
 */
export function filterAndSortTasks(
  tasks: Task[],
  mode: TaskViewMode,
  options: TaskFilterOptions
): Task[] {
  const staleDays = options.staleDays ?? 14;
  const query = options.searchQuery?.trim().toLowerCase() ?? '';

  const filtered = tasks.filter((task) => {
    if (!options.showCompleted && task.status === 'done' && mode !== 'all') {
      return false;
    }

    if (options.priorityFilter && options.priorityFilter !== 'all') {
      if (task.priority !== options.priorityFilter) return false;
    }

    if (query) {
      const hay = `${task.title} ${task.description}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    switch (mode) {
      case 'all':
        return options.showCompleted ? true : task.status !== 'done';
      case 'by_category':
        return options.categoryId ? task.category_id === options.categoryId : true;
      case 'overdue':
        return isTaskOverdue(task, options.todayStr);
      case 'unscheduled':
        return isTaskUnscheduled(task);
      case 'stale':
        return isTaskStale(task, options.todayStr, staleDays);
      default:
        return true;
    }
  });

  const sortBy: TaskSortOption = options.sortBy ?? 'priority';

  return [...filtered].sort((a, b) => {
    // Việc chưa hoàn thành luôn đứng trước việc đã xong
    if (a.status === 'done' && b.status !== 'done') return 1;
    if (a.status !== 'done' && b.status === 'done') return -1;

    switch (sortBy) {
      case 'due_date_asc': {
        if (a.due_date && b.due_date && a.due_date !== b.due_date) {
          return a.due_date.localeCompare(b.due_date);
        }
        if (a.due_date && !b.due_date) return -1;
        if (!a.due_date && b.due_date) return 1;
        break;
      }
      case 'due_date_desc': {
        if (a.due_date && b.due_date && a.due_date !== b.due_date) {
          return b.due_date.localeCompare(a.due_date);
        }
        if (a.due_date && !b.due_date) return -1;
        if (!a.due_date && b.due_date) return 1;
        break;
      }
      case 'newest':
        return b.created_at.localeCompare(a.created_at);
      case 'oldest':
        return a.created_at.localeCompare(b.created_at);
      case 'title_asc':
        return a.title.localeCompare(b.title, 'vi');
      case 'manual': {
        const orderA = a.sort_order ?? Number.MAX_SAFE_INTEGER;
        const orderB = b.sort_order ?? Number.MAX_SAFE_INTEGER;
        if (orderA !== orderB) return orderA - orderB;
        return b.created_at.localeCompare(a.created_at);
      }
      case 'priority':
      default:
        break;
    }

    // Mặc định (hoặc tie-breaker): ưu tiên theo ma trận 4 mức
    const pDiff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (pDiff !== 0) return pDiff;

    // Việc có hạn cuối gần hơn xếp trước
    if (a.due_date && b.due_date && a.due_date !== b.due_date) {
      return a.due_date.localeCompare(b.due_date);
    }
    if (a.due_date && !b.due_date) return -1;
    if (!a.due_date && b.due_date) return 1;

    return b.created_at.localeCompare(a.created_at);
  });
}
