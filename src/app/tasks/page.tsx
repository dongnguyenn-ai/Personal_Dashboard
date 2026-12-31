'use client';

import React, { useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Circle,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import type { Task, TaskPriority, TaskViewMode } from '@/types/database';
import {
  PRIORITY_META,
  filterAndSortTasks,
  isTaskOverdue,
  isTaskStale,
  isTaskUnscheduled,
} from '@/lib/domain/task-filters';
import { cn, formatLocalDateStr, toLocalDateTimeInputValue } from '@/lib/utils';

const VIEW_TABS: Array<{ id: TaskViewMode; label: string }> = [
  { id: 'all', label: 'Tất cả công việc' },
  { id: 'by_category', label: 'Theo phân loại' },
  { id: 'overdue', label: 'Quá hạn' },
  { id: 'unscheduled', label: 'Chờ lên lịch' },
  { id: 'stale', label: 'Việc tồn đọng' },
];

export default function TasksPage() {
  const {
    profile,
    tasks,
    taskCategories,
    courses,
    deadlines,
    goals,
    milestones,
    saveTask,
    toggleTaskDone,
    deleteTask,
    addTaskCategory,
    deleteTaskCategory,
    pushToast,
  } = useAppData();

  const todayStr = formatLocalDateStr();
  const [viewMode, setViewMode] = useState<TaskViewMode>('all');
  const [selectedCatId, setSelectedCatId] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [showCompleted, setShowCompleted] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState('#0ea5e9');

  // State biểu mẫu
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('important');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [remindAt, setRemindAt] = useState('');
  const [courseId, setCourseId] = useState('');
  const [deadlineId, setDeadlineId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');

  const counts = useMemo(
    () => ({
      overdue: tasks.filter((t) => isTaskOverdue(t, todayStr)).length,
      unscheduled: tasks.filter((t) => isTaskUnscheduled(t)).length,
      stale: tasks.filter((t) => isTaskStale(t, todayStr, profile.stale_task_days)).length,
    }),
    [tasks, todayStr, profile.stale_task_days]
  );

  const visibleTasks = useMemo(
    () =>
      filterAndSortTasks(tasks, viewMode, {
        todayStr,
        staleDays: profile.stale_task_days,
        categoryId: selectedCatId || null,
        priorityFilter,
        showCompleted,
        searchQuery,
      }),
    [tasks, viewMode, todayStr, profile.stale_task_days, selectedCatId, priorityFilter, showCompleted, searchQuery]
  );

  const selectedCategory = taskCategories.find((c) => c.id === categoryId);
  const isStudyCategory = selectedCategory?.slug === 'study';
  const isGoalCategory = selectedCategory?.slug === 'goal_12w';

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setCategoryId(taskCategories[0]?.id ?? '');
    setPriority('important');
    setStartDate('');
    setDueDate('');
    setScheduledDate('');
    setRemindAt('');
    setCourseId('');
    setDeadlineId('');
    setMilestoneId('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setCategoryId(task.category_id || '');
    setPriority(task.priority);
    setStartDate(task.start_date || '');
    setDueDate(task.due_date || '');
    setScheduledDate(task.scheduled_date || '');
    setRemindAt(task.remind_at ? toLocalDateTimeInputValue(task.remind_at) : '');
    setCourseId(task.course_id || '');
    setDeadlineId(task.deadline_id || '');
    setMilestoneId(task.milestone_id || '');
    setModalOpen(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      pushToast('Vui lòng nhập tên công việc.', 'error');
      return;
    }
    saveTask({
      id: editingTask?.id,
      title: title.trim(),
      description: description.trim(),
      category_id: categoryId || null,
      priority,
      status: editingTask?.status ?? 'todo',
      start_date: startDate || null,
      due_date: dueDate || null,
      scheduled_date: scheduledDate || null,
      remind_at: remindAt ? new Date(remindAt).toISOString() : null,
      course_id: isStudyCategory ? courseId || null : null,
      deadline_id: isStudyCategory ? deadlineId || null : null,
      milestone_id: isGoalCategory ? milestoneId || null : null,
      completed_at: editingTask?.completed_at ?? null,
    });
    pushToast(editingTask ? 'Đã cập nhật việc cần làm.' : 'Đã thêm việc mới.', 'success');
    setModalOpen(false);
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    addTaskCategory({ name: newCatName.trim(), slug, color: newCatColor });
    setNewCatName('');
    pushToast('Đã thêm phân loại mới.', 'success');
  };

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast('Trình duyệt này không hỗ trợ thông báo đẩy.', 'error');
      return;
    }
    const permission = await Notification.requestPermission();
    pushToast(
      permission === 'granted'
        ? 'Đã bật thông báo nhắc việc trên trình duyệt!'
        : 'Bạn đã từ chối quyền thông báo. Nhắc việc vẫn hiển thị bên trong ứng dụng.',
      permission === 'granted' ? 'success' : 'info'
    );
  };

  const availableDeadlines = deadlines.filter((d) => !courseId || d.course_id === courseId);

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      {/* Tiêu đề */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Danh sách việc cần làm</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Sắp xếp theo ma trận 4 mức ưu tiên · Việc tồn đọng: quá {profile.stale_task_days} ngày chưa cập nhật
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={requestNotificationPermission}
            className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Bell className="h-3.5 w-3.5" /> Bật thông báo
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Thêm việc mới
          </button>
        </div>
      </div>

      {/* 5 chế độ xem */}
      <div className="mb-4 flex flex-wrap gap-1.5 border-b pb-3">
        {VIEW_TABS.map((tab) => {
          const active = viewMode === tab.id;
          const badgeCount =
            tab.id === 'overdue'
              ? counts.overdue
              : tab.id === 'unscheduled'
                ? counts.unscheduled
                : tab.id === 'stale'
                  ? counts.stale
                  : null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition',
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
              )}
            >
              {tab.label}
              {badgeCount !== null && badgeCount > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.2 text-[10px]',
                    active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
                  )}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bộ lọc phụ */}
      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm việc..."
              className="rounded-lg border bg-[var(--surface)] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent)]"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'all')}
            className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none"
          >
            <option value="all">Tất cả mức ưu tiên</option>
            {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_META[p].label}
              </option>
            ))}
          </select>

          {viewMode === 'by_category' && (
            <select
              value={selectedCatId}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="">Tất cả phân loại</option>
              {taskCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-muted)]">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          Hiện cả việc đã hoàn thành
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        {/* Danh sách việc */}
        <div className="space-y-2">
          {visibleTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-[var(--surface)] p-10 text-center text-xs text-[var(--text-muted)]">
              Không có công việc nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            visibleTasks.map((task) => {
              const cat = taskCategories.find((c) => c.id === task.category_id);
              const course = courses.find((c) => c.id === task.course_id);
              const dl = deadlines.find((d) => d.id === task.deadline_id);
              const ms = milestones.find((m) => m.id === task.milestone_id);
              const overdue = isTaskOverdue(task, todayStr);
              const stale = isTaskStale(task, todayStr, profile.stale_task_days);
              const pMeta = PRIORITY_META[task.priority];

              return (
                <div
                  key={task.id}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border bg-[var(--surface)] p-3.5 transition hover:border-[var(--accent)]/60',
                    task.status === 'done' && 'opacity-65'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleTaskDone(task.id)}
                    className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--accent)]"
                    aria-label="Đổi trạng thái hoàn thành"
                  >
                    {task.status === 'done' ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 cursor-pointer" onClick={() => openEditModal(task)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'text-sm font-medium',
                          task.status === 'done' && 'line-through'
                        )}
                      >
                        {task.title}
                      </span>
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-[10px] font-medium',
                          pMeta.badgeClass
                        )}
                      >
                        {pMeta.shortLabel}
                      </span>
                      {overdue && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-200">
                          Quá hạn
                        </span>
                      )}
                      {stale && !overdue && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                          Tồn đọng
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-muted)]">
                        {task.description}
                      </p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                      {cat && (
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          {cat.name}
                        </span>
                      )}
                      {course && (
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700 dark:bg-blue-950/50 dark:text-blue-200">
                          {course.name}
                          {dl ? ` · ${dl.title}` : ''}
                        </span>
                      )}
                      {ms && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200">
                          12T: {ms.title}
                        </span>
                      )}
                      {task.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3 w-3" />
                          Hạn: {task.due_date}
                        </span>
                      )}
                      {task.scheduled_date && <span>Làm ngày: {task.scheduled_date}</span>}
                      {task.remind_at && (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                          <Bell className="h-3 w-3" /> Có nhắc lịch
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      deleteTask(task.id);
                      pushToast('Đã xóa công việc.', 'info');
                    }}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    aria-label="Xóa"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Quản lý phân loại */}
        <aside className="space-y-3 rounded-2xl border bg-[var(--surface)] p-4 h-fit">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Tag className="h-3.5 w-3.5" /> Phân loại công việc
          </div>
          <div className="space-y-1.5">
            {taskCategories.map((cat) => {
              const cnt = tasks.filter((t) => t.category_id === cat.id && t.status !== 'done').length;
              return (
                <div
                  key={cat.id}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('by_category');
                      setSelectedCatId(cat.id);
                    }}
                    className="flex items-center gap-2 text-left"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span>{cat.name}</span>
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[var(--text-muted)]">{cnt}</span>
                    {!cat.is_system && (
                      <button
                        type="button"
                        onClick={() => deleteTaskCategory(cat.id)}
                        className="text-[var(--text-muted)] hover:text-rose-600"
                        title="Xóa phân loại"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <form onSubmit={handleAddCategory} className="space-y-2 border-t pt-3">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Thêm phân loại mới..."
              className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
            <div className="flex items-center justify-between gap-2">
              <input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border bg-transparent"
              />
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[var(--surface-muted)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
              >
                + Thêm nhãn
              </button>
            </div>
          </form>
        </aside>
      </div>

      {/* Hộp thoại tạo / sửa việc */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Chỉnh sửa công việc' : 'Thêm công việc mới'}
        size="lg"
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">Tên công việc</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Hoàn thành bài tập lớn chương 4..."
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Mô tả chi tiết</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Phân loại</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                <option value="">-- Không phân loại --</option>
                {taskCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mức độ ưu tiên (4 mức)</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                {(Object.keys(PRIORITY_META) as TaskPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_META[p].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Liên kết Học tập */}
          {isStudyCategory && (
            <div className="grid gap-3 rounded-xl border bg-blue-50/60 p-3 dark:bg-blue-950/20 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Liên kết môn học</label>
                <select
                  value={courseId}
                  onChange={(e) => {
                    setCourseId(e.target.value);
                    setDeadlineId('');
                  }}
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-xs outline-none"
                >
                  <option value="">-- Chọn môn học --</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Bài tập / Kỳ thi (tùy chọn)
                </label>
                <select
                  value={deadlineId}
                  onChange={(e) => setDeadlineId(e.target.value)}
                  className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-xs outline-none"
                >
                  <option value="">-- Không chọn --</option>
                  {availableDeadlines.map((d) => (
                    <option key={d.id} value={d.id}>
                      [{d.kind === 'exam' ? 'Thi' : 'BT'}] {d.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Liên kết Mục tiêu 12 tuần */}
          {isGoalCategory && (
            <div className="rounded-xl border bg-emerald-50/60 p-3 dark:bg-emerald-950/20">
              <label className="mb-1 block text-xs font-medium">
                Gắn với nhiệm vụ lớn trong Kế hoạch 12 tuần
              </label>
              <select
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-xs outline-none"
              >
                <option value="">-- Chọn nhiệm vụ lớn --</option>
                {goals.map((g) => (
                  <optgroup key={g.id} label={g.title}>
                    {milestones
                      .filter((m) => m.goal_id === g.id)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày bắt đầu</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Hạn cuối</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày muốn làm</label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Thời điểm thông báo nhắc việc (tùy chọn)
            </label>
            <input
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              {editingTask ? 'Lưu cập nhật' : 'Tạo việc'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
