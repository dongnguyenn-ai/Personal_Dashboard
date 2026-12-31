import type { GoalMilestone, Task } from '@/types/database';

export interface ProgressStats {
  completedCount: number;
  totalCount: number;
  percentage: number;
}

/**
 * Tính phần trăm hoàn thành theo công thức:
 * P = 0% nếu tổng = 0; ngược lại round((hoàn thành / tổng) * 100).
 */
export function computePercentage(completedCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  return Math.round((completedCount / totalCount) * 100);
}

/**
 * Tính tiến độ của một nhiệm vụ lớn (milestone) dựa trên các việc cần làm gắn nhãn.
 */
export function calculateMilestoneProgress(milestoneId: string, tasks: Task[]): ProgressStats {
  const linked = tasks.filter((task) => task.milestone_id === milestoneId);
  const completedCount = linked.filter((task) => task.status === 'done').length;
  const totalCount = linked.length;
  return {
    completedCount,
    totalCount,
    percentage: computePercentage(completedCount, totalCount),
  };
}

/**
 * Tính tiến độ tổng thể của một mục tiêu trong kế hoạch 12 tuần.
 */
export function calculateGoalProgress(
  goalId: string,
  milestones: GoalMilestone[],
  tasks: Task[]
): ProgressStats {
  const milestoneIds = new Set(milestones.filter((m) => m.goal_id === goalId).map((m) => m.id));
  const linked = tasks.filter((task) => task.milestone_id && milestoneIds.has(task.milestone_id));
  const completedCount = linked.filter((task) => task.status === 'done').length;
  const totalCount = linked.length;
  return {
    completedCount,
    totalCount,
    percentage: computePercentage(completedCount, totalCount),
  };
}

/**
 * Xác định tuần hiện tại (từ 1 đến 12) trong một chu kỳ 12 tuần.
 */
export function getCurrentPlannerWeek(cycleStartDate: string, todayStr: string): number {
  const [sy, sm, sd] = cycleStartDate.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const startMs = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const todayMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const diffDays = Math.floor((todayMs - startMs) / 86_400_000);
  if (diffDays < 0) return 1;
  return Math.min(12, Math.floor(diffDays / 7) + 1);
}
