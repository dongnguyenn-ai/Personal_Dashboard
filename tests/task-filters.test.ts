import { describe, expect, it } from 'vitest';
import {
  filterAndSortTasks,
  isTaskOverdue,
  isTaskStale,
  isTaskUnscheduled,
} from '@/lib/domain/task-filters';
import type { Task } from '@/types/database';

function makeTask(overrides: Partial<Task>): Task {
  return {
    id: 't-1',
    title: 'Việc mẫu',
    description: '',
    category_id: 'cat-1',
    priority: 'important',
    status: 'todo',
    start_date: null,
    due_date: null,
    scheduled_date: null,
    remind_at: null,
    course_id: null,
    deadline_id: null,
    milestone_id: null,
    completed_at: null,
    created_at: '2026-12-28T00:00:00.000Z',
    updated_at: '2026-12-28T00:00:00.000Z',
    ...overrides,
  };
}

describe('Bộ lọc 5 chế độ xem & sắp xếp việc cần làm', () => {
  const today = '2026-12-30';
  const tasks: Task[] = [
    makeTask({ id: 'overdue', title: 'Quá hạn', due_date: '2026-12-25', priority: 'urgent' }),
    makeTask({ id: 'unsched', title: 'Chờ lên lịch', priority: 'later' }),
    makeTask({
      id: 'stale',
      title: 'Tồn đọng',
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
      priority: 'urgent_important',
    }),
    makeTask({ id: 'done', title: 'Đã xong', due_date: '2026-12-20', status: 'done' }),
  ];

  it('nhận diện chính xác việc quá hạn, chờ lên lịch và tồn đọng', () => {
    expect(isTaskOverdue(tasks[0], today)).toBe(true);
    expect(isTaskOverdue(tasks[3], today)).toBe(false);
    expect(isTaskUnscheduled(tasks[1])).toBe(true);
    expect(isTaskUnscheduled(tasks[0])).toBe(false);
    expect(isTaskStale(tasks[2], today, 14)).toBe(true);
    expect(isTaskStale(tasks[0], today, 14)).toBe(false);
  });

  it('lọc đúng tab và sắp xếp theo 4 mức ưu tiên ma trận Eisenhower', () => {
    const allOpen = filterAndSortTasks(tasks, 'all', { todayStr: today, showCompleted: false });
    expect(allOpen.map((t) => t.id)).toEqual(['stale', 'overdue', 'unsched']);

    const overdueOnly = filterAndSortTasks(tasks, 'overdue', { todayStr: today });
    expect(overdueOnly.map((t) => t.id)).toEqual(['overdue']);

    const staleOnly = filterAndSortTasks(tasks, 'stale', { todayStr: today, staleDays: 14 });
    expect(staleOnly.map((t) => t.id)).toEqual(['stale']);
  });

  it('hỗ trợ sắp xếp theo hạn cuối, tên và thứ tự thủ công', () => {
    const byDue = filterAndSortTasks(tasks, 'all', {
      todayStr: today,
      showCompleted: false,
      sortBy: 'due_date_asc',
    });
    expect(byDue[0].id).toBe('overdue');

    const byTitle = filterAndSortTasks(tasks, 'all', {
      todayStr: today,
      showCompleted: false,
      sortBy: 'title_asc',
    });
    expect(byTitle.map((t) => t.id)).toEqual(['unsched', 'overdue', 'stale']);

    const manualTasks: Task[] = [
      makeTask({ id: 'm1', title: 'A', sort_order: 2 }),
      makeTask({ id: 'm2', title: 'B', sort_order: 0 }),
      makeTask({ id: 'm3', title: 'C', sort_order: 1 }),
    ];
    const byManual = filterAndSortTasks(manualTasks, 'all', {
      todayStr: today,
      sortBy: 'manual',
    });
    expect(byManual.map((t) => t.id)).toEqual(['m2', 'm3', 'm1']);
  });
});
