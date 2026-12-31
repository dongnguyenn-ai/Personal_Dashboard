import { describe, expect, it } from 'vitest';
import {
  calculateGoalProgress,
  computePercentage,
  getCurrentPlannerWeek,
} from '@/lib/domain/planner-progress';
import type { GoalMilestone, Task } from '@/types/database';

describe('Tính tiến độ Kế hoạch năm 12 tuần', () => {
  it('trả về 0% khi chưa có việc con nào', () => {
    expect(computePercentage(0, 0)).toBe(0);
    expect(calculateGoalProgress('g1', [], [])).toEqual({
      completedCount: 0,
      totalCount: 0,
      percentage: 0,
    });
  });

  it('tính đúng phần trăm làm tròn dựa trên các việc gắn nhãn', () => {
    const milestones: GoalMilestone[] = [
      { id: 'm1', goal_id: 'g1', title: 'M1', sort_order: 1 },
      { id: 'm2', goal_id: 'g1', title: 'M2', sort_order: 2 },
    ];
    const make = (id: string, ms: string, done: boolean): Task => ({
      id,
      title: id,
      description: '',
      category_id: null,
      priority: 'important',
      status: done ? 'done' : 'todo',
      milestone_id: ms,
      created_at: '',
      updated_at: '',
    });
    const tasks = [make('1', 'm1', true), make('2', 'm1', false), make('3', 'm2', true)];
    expect(calculateGoalProgress('g1', milestones, tasks)).toEqual({
      completedCount: 2,
      totalCount: 3,
      percentage: 67,
    });
  });

  it('tính đúng tuần hiện tại trong chu kỳ 12 tuần', () => {
    expect(getCurrentPlannerWeek('2026-12-01', '2026-12-01')).toBe(1);
    expect(getCurrentPlannerWeek('2026-12-01', '2026-12-15')).toBe(3);
    expect(getCurrentPlannerWeek('2026-12-01', '2027-06-01')).toBe(12);
  });
});
