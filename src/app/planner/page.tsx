'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  calculateGoalProgress,
  calculateMilestoneProgress,
  getCurrentPlannerWeek,
} from '@/lib/domain/planner-progress';
import { cn, formatLocalDateStr } from '@/lib/utils';

export default function Planner12WeekPage() {
  const {
    goals,
    milestones,
    tasks,
    taskCategories,
    saveGoal,
    deleteGoal,
    saveMilestone,
    deleteMilestone,
    saveTask,
    toggleTaskDone,
    pushToast,
  } = useAppData();

  const todayStr = formatLocalDateStr();
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [gTitle, setGTitle] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [gCycle, setGCycle] = useState('Chu kỳ 12 tuần');
  const [gStart, setGStart] = useState(todayStr);
  const [gColor, setGColor] = useState('#2f6f5e');

  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, string>>({});
  const [taskInputs, setTaskInputs] = useState<Record<string, string>>({});

  const goalCategoryId =
    taskCategories.find((c) => c.slug === 'goal_12w')?.id ?? taskCategories[0]?.id ?? null;

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gTitle.trim()) return;
    const startDt = new Date(gStart);
    startDt.setDate(startDt.getDate() + 84);
    saveGoal({
      title: gTitle.trim(),
      description: gDesc.trim(),
      cycle_name: gCycle.trim() || 'Chu kỳ 12 tuần',
      cycle_start_date: gStart,
      cycle_end_date: formatLocalDateStr(startDt),
      color: gColor,
    });
    setGTitle('');
    setGDesc('');
    setGoalModalOpen(false);
    pushToast('Đã thêm mục tiêu 12 tuần mới.', 'success');
  };

  const handleAddMilestone = (goalId: string) => {
    const title = (milestoneInputs[goalId] ?? '').trim();
    if (!title) return;
    const count = milestones.filter((m) => m.goal_id === goalId).length;
    saveMilestone({
      goal_id: goalId,
      title,
      week_number: Math.min(12, count + 1),
      sort_order: count + 1,
    });
    setMilestoneInputs((prev) => ({ ...prev, [goalId]: '' }));
    pushToast('Đã thêm nhiệm vụ lớn.', 'success');
  };

  const handleQuickAddTask = (milestoneId: string) => {
    const title = (taskInputs[milestoneId] ?? '').trim();
    if (!title) return;
    saveTask({
      title,
      description: '',
      category_id: goalCategoryId,
      priority: 'important',
      status: 'todo',
      milestone_id: milestoneId,
      start_date: null,
      due_date: null,
      scheduled_date: null,
      remind_at: null,
      course_id: null,
      deadline_id: null,
      completed_at: null,
    });
    setTaskInputs((prev) => ({ ...prev, [milestoneId]: '' }));
    pushToast('Đã thêm việc cần làm và gắn nhãn mục tiêu 12 tuần.', 'success');
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Kế hoạch năm 12 tuần</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Mục tiêu → Nhiệm vụ lớn → Việc cần làm gắn nhãn từ To-do · Phần trăm hoàn thành tự động tính
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGoalModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-4 w-4" /> Thêm mục tiêu 12 tuần
        </button>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-[var(--surface)] p-12 text-center text-xs text-[var(--text-muted)]">
          Chưa có mục tiêu nào. Bắt đầu bằng 1–3 mục tiêu quan trọng nhất cho 12 tuần tới!
        </div>
      ) : (
        <div className="space-y-5">
          {goals.map((goal) => {
            const progress = calculateGoalProgress(goal.id, milestones, tasks);
            const currentWeek = getCurrentPlannerWeek(goal.cycle_start_date, todayStr);
            const goalMilestones = milestones
              .filter((m) => m.goal_id === goal.id)
              .sort((a, b) => a.sort_order - b.sort_order);

            return (
              <section
                key={goal.id}
                className="overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs"
              >
                {/* Đầu thẻ mục tiêu */}
                <div className="border-b p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: goal.color }}
                      >
                        <Target className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold">{goal.title}</h2>
                          <span className="rounded-full bg-[var(--surface-muted)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            Tuần {currentWeek} / 12
                          </span>
                        </div>
                        {goal.description && (
                          <p className="mt-1 text-xs text-[var(--text-muted)]">{goal.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xl font-bold tabular-nums" style={{ color: goal.color }}>
                          {progress.percentage}%
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {progress.completedCount}/{progress.totalCount} việc xong
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteGoal(goal.id)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title="Xóa mục tiêu"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Thanh tiến độ tổng */}
                  <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${progress.percentage}%`,
                        backgroundColor: goal.color,
                      }}
                    />
                  </div>
                </div>

                {/* Các nhiệm vụ lớn & việc con */}
                <div className="divide-y">
                  {goalMilestones.map((ms) => {
                    const msProg = calculateMilestoneProgress(ms.id, tasks);
                    const linkedTasks = tasks.filter((t) => t.milestone_id === ms.id);

                    return (
                      <div key={ms.id} className="p-4">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">{ms.title}</span>
                            {ms.week_number && (
                              <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                                Hạn tuần {ms.week_number}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-[var(--text-muted)]">
                              {msProg.percentage}% ({msProg.completedCount}/{msProg.totalCount})
                            </span>
                            <button
                              type="button"
                              onClick={() => deleteMilestone(ms.id)}
                              className="text-[var(--text-muted)] hover:text-rose-600"
                              title="Xóa nhiệm vụ lớn"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${msProg.percentage}%`, backgroundColor: goal.color }}
                          />
                        </div>

                        <div className="space-y-1.5 pl-1">
                          {linkedTasks.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => toggleTaskDone(task.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-[var(--surface-muted)]"
                            >
                              {task.status === 'done' ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                              ) : (
                                <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                              )}
                              <span
                                className={cn(
                                  task.status === 'done' && 'text-[var(--text-muted)] line-through'
                                )}
                              >
                                {task.title}
                              </span>
                            </button>
                          ))}

                          <div className="flex gap-2 pt-1">
                            <input
                              type="text"
                              value={taskInputs[ms.id] ?? ''}
                              onChange={(e) =>
                                setTaskInputs((prev) => ({ ...prev, [ms.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleQuickAddTask(ms.id);
                                }
                              }}
                              placeholder="+ Thêm nhanh việc nhỏ vào nhiệm vụ này (Enter)..."
                              className="flex-1 rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleQuickAddTask(ms.id)}
                              className="rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                            >
                              Thêm
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Thêm nhiệm vụ lớn */}
                  <div className="flex gap-2 bg-[var(--surface-muted)]/40 p-3.5">
                    <input
                      type="text"
                      value={milestoneInputs[goal.id] ?? ''}
                      onChange={(e) =>
                        setMilestoneInputs((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddMilestone(goal.id);
                        }
                      }}
                      placeholder="Thêm nhiệm vụ lớn (task lớn) cho mục tiêu này..."
                      className="flex-1 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddMilestone(goal.id)}
                      className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
                    >
                      + Nhiệm vụ lớn
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Hộp thoại thêm mục tiêu */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Tạo mục tiêu 12 tuần mới"
        size="sm"
      >
        <form onSubmit={handleCreateGoal} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Tên mục tiêu</label>
            <input
              type="text"
              required
              value={gTitle}
              onChange={(e) => setGTitle(e.target.value)}
              placeholder="Ví dụ: Đọc xong 6 cuốn sách chuyên ngành"
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Mô tả / lý do</label>
            <textarea
              rows={2}
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Tên chu kỳ</label>
              <input
                type="text"
                value={gCycle}
                onChange={(e) => setGCycle(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày bắt đầu</label>
              <input
                type="date"
                value={gStart}
                onChange={(e) => setGStart(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Màu nhấn</label>
            <input
              type="color"
              value={gColor}
              onChange={(e) => setGColor(e.target.value)}
              className="h-8 w-14 cursor-pointer rounded border"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGoalModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white"
            >
              Tạo mục tiêu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
