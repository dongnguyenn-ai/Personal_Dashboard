'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import type { Course, CourseDeadline, CourseStatus, DeadlineKind } from '@/types/database';
import { cn } from '@/lib/utils';

const STATUS_SECTIONS: Array<{ status: CourseStatus; label: string; tone: string }> = [
  { status: 'in_progress', label: 'Đang học', tone: 'bg-blue-500' },
  { status: 'planned', label: 'Chưa học', tone: 'bg-amber-500' },
  { status: 'completed', label: 'Đã học', tone: 'bg-emerald-500' },
];

export default function StudyPage() {
  const {
    courses,
    deadlines,
    tasks,
    saveCourse,
    deleteCourse,
    saveDeadline,
    toggleDeadlineDone,
    deleteDeadline,
    pushToast,
  } = useAppData();

  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cSemester, setCSemester] = useState('');
  const [cStatus, setCStatus] = useState<CourseStatus>('in_progress');
  const [cColor, setCColor] = useState('#3b82f6');
  const [cCredits, setCCredits] = useState(3);

  const [dlModalOpen, setDlModalOpen] = useState(false);
  const [editingDl, setEditingDl] = useState<CourseDeadline | null>(null);
  const [dlCourseId, setDlCourseId] = useState('');
  const [dlTitle, setDlTitle] = useState('');
  const [dlKind, setDlKind] = useState<DeadlineKind>('assignment');
  const [dlStart, setDlStart] = useState('');
  const [dlDue, setDlDue] = useState('');
  const [dlNotes, setDlNotes] = useState('');

  const upcomingDeadlines = useMemo(
    () =>
      [...deadlines].sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return a.due_date.localeCompare(b.due_date);
      }),
    [deadlines]
  );

  const openNewCourse = () => {
    setEditingCourse(null);
    setCCode('');
    setCName('');
    setCSemester('HK1 2026-2027');
    setCStatus('in_progress');
    setCColor('#3b82f6');
    setCCredits(3);
    setCourseModalOpen(true);
  };

  const openEditCourse = (course: Course) => {
    setEditingCourse(course);
    setCCode(course.code);
    setCName(course.name);
    setCSemester(course.semester);
    setCStatus(course.status);
    setCColor(course.color);
    setCCredits(course.credits);
    setCourseModalOpen(true);
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    saveCourse({
      id: editingCourse?.id,
      code: cCode.trim(),
      name: cName.trim(),
      semester: cSemester.trim(),
      status: cStatus,
      color: cColor,
      credits: Math.max(0, Number(cCredits) || 0),
    });
    pushToast(editingCourse ? 'Đã cập nhật môn học.' : 'Đã thêm môn học mới.', 'success');
    setCourseModalOpen(false);
  };

  const openNewDeadline = (defaultCourseId?: string) => {
    setEditingDl(null);
    setDlCourseId(defaultCourseId || courses[0]?.id || '');
    setDlTitle('');
    setDlKind('assignment');
    setDlStart('');
    setDlDue('');
    setDlNotes('');
    setDlModalOpen(true);
  };

  const openEditDeadline = (dl: CourseDeadline) => {
    setEditingDl(dl);
    setDlCourseId(dl.course_id);
    setDlTitle(dl.title);
    setDlKind(dl.kind);
    setDlStart(dl.start_date || '');
    setDlDue(dl.due_date);
    setDlNotes(dl.notes);
    setDlModalOpen(true);
  };

  const handleSaveDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlCourseId || !dlTitle.trim() || !dlDue) {
      pushToast('Vui lòng chọn môn học, nhập tên và hạn kết thúc.', 'error');
      return;
    }
    saveDeadline({
      id: editingDl?.id,
      course_id: dlCourseId,
      title: dlTitle.trim(),
      kind: dlKind,
      start_date: dlStart || null,
      due_date: dlDue,
      notes: dlNotes.trim(),
      completed: editingDl?.completed ?? false,
    });
    pushToast('Đã lưu bài tập / kỳ thi.', 'success');
    setDlModalOpen(false);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Bảng điều khiển học tập</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tổng hợp môn học theo trạng thái, bài tập lớn, kỳ thi và các việc liên kết từ To-do
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openNewDeadline()}
            disabled={courses.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
          >
            <CalendarClock className="h-3.5 w-3.5" /> Thêm Bài tập / Kỳ thi
          </button>
          <button
            type="button"
            onClick={openNewCourse}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Thêm môn học
          </button>
        </div>
      </div>

      {/* Mốc Bài tập / Kỳ thi sắp tới */}
      <section className="mb-6 rounded-2xl border bg-[var(--surface)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <GraduationCap className="h-4 w-4 text-[var(--accent)]" /> Bài tập & Kỳ thi
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            {deadlines.filter((d) => !d.completed).length} mốc chưa hoàn thành
          </span>
        </div>

        {upcomingDeadlines.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-muted)]">
            Chưa có bài tập hay kỳ thi nào. Nhấn &quot;Thêm Bài tập / Kỳ thi&quot; để bắt đầu theo dõi.
          </p>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {upcomingDeadlines.map((dl) => {
              const course = courses.find((c) => c.id === dl.course_id);
              const linkedCount = tasks.filter((t) => t.deadline_id === dl.id).length;
              return (
                <div
                  key={dl.id}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border p-3',
                    dl.completed && 'opacity-60'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => toggleDeadlineDone(dl.id)}
                    className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--accent)]"
                  >
                    {dl.completed ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                    ) : (
                      <Circle className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded px-1.5 py-0.5 text-[10px] font-semibold',
                          dl.kind === 'exam'
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-200'
                        )}
                      >
                        {dl.kind === 'exam' ? 'Kỳ thi' : 'Bài tập'}
                      </span>
                      <span className={cn('truncate text-sm font-medium', dl.completed && 'line-through')}>
                        {dl.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                      {course && <span>{course.name}</span>}
                      <span>
                        {dl.start_date ? `${dl.start_date} → ` : 'Hạn: '}
                        <strong>{dl.due_date}</strong>
                      </span>
                      {linkedCount > 0 && <span>{linkedCount} việc liên kết</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditDeadline(dl)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDeadline(dl.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Danh sách môn học chia theo 3 trạng thái */}
      <div className="space-y-5">
        {STATUS_SECTIONS.map((section) => {
          const list = courses.filter((c) => c.status === section.status);
          return (
            <section key={section.status}>
              <div className="mb-2.5 flex items-center gap-2">
                <span className={cn('h-2.5 w-2.5 rounded-full', section.tone)} />
                <h2 className="text-sm font-semibold">
                  {section.label} ({list.length})
                </h2>
              </div>

              {list.length === 0 ? (
                <div className="rounded-xl border border-dashed px-4 py-5 text-center text-xs text-[var(--text-muted)]">
                  Chưa có môn học nào ở nhóm &quot;{section.label}&quot;.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((course) => {
                    const courseTasks = tasks.filter((t) => t.course_id === course.id);
                    const doneTasks = courseTasks.filter((t) => t.status === 'done').length;
                    const courseDeadlines = deadlines.filter(
                      (d) => d.course_id === course.id && !d.completed
                    );

                    return (
                      <div
                        key={course.id}
                        className="flex flex-col rounded-2xl border bg-[var(--surface)] p-4 transition hover:border-[var(--accent)]/60"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <div
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                              style={{ backgroundColor: course.color }}
                            >
                              <BookOpen className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="truncate text-sm font-semibold">{course.name}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {course.code || 'Mã môn'} · {course.credits} tín chỉ
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => openEditCourse(course)}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteCourse(course.id)}
                              className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>{course.semester || 'Chưa ghi học kỳ'}</span>
                          <span>· {courseDeadlines.length} hạn sắp tới</span>
                          <span>
                            · Việc: {doneTasks}/{courseTasks.length}
                          </span>
                        </div>

                        <div className="mt-3 border-t pt-2.5">
                          <button
                            type="button"
                            onClick={() => openNewDeadline(course.id)}
                            className="text-xs font-medium text-[var(--accent)] hover:underline"
                          >
                            + Thêm bài tập / kỳ thi
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Hộp thoại môn học */}
      <Modal
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? 'Chỉnh sửa môn học' : 'Thêm môn học mới'}
        size="sm"
      >
        <form onSubmit={handleSaveCourse} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Tên môn học</label>
            <input
              type="text"
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Ví dụ: Trí tuệ nhân tạo"
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Mã môn</label>
              <input
                type="text"
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                placeholder="CO3061"
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Số tín chỉ</label>
              <input
                type="number"
                min={0}
                value={cCredits}
                onChange={(e) => setCCredits(Number(e.target.value) || 0)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Học kỳ</label>
            <input
              type="text"
              value={cSemester}
              onChange={(e) => setCSemester(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-[1fr_72px] gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Trạng thái</label>
              <select
                value={cStatus}
                onChange={(e) => setCStatus(e.target.value as CourseStatus)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                <option value="in_progress">Đang học</option>
                <option value="planned">Chưa học</option>
                <option value="completed">Đã học</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Màu sắc</label>
              <input
                type="color"
                value={cColor}
                onChange={(e) => setCColor(e.target.value)}
                className="h-9 w-full cursor-pointer rounded border"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white"
            >
              Lưu môn học
            </button>
          </div>
        </form>
      </Modal>

      {/* Hộp thoại Bài tập / Kỳ thi */}
      <Modal
        open={dlModalOpen}
        onClose={() => setDlModalOpen(false)}
        title={editingDl ? 'Chỉnh sửa bài tập / kỳ thi' : 'Thêm bài tập hoặc kỳ thi'}
        size="sm"
      >
        <form onSubmit={handleSaveDeadline} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Môn học</label>
            <select
              required
              value={dlCourseId}
              onChange={(e) => setDlCourseId(e.target.value)}
              className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setDlKind('assignment')}
              className={cn(
                'rounded-lg border py-2 font-medium',
                dlKind === 'assignment' && 'border-sky-500 bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200'
              )}
            >
              Bài tập (Assignment)
            </button>
            <button
              type="button"
              onClick={() => setDlKind('exam')}
              className={cn(
                'rounded-lg border py-2 font-medium',
                dlKind === 'exam' && 'border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
              )}
            >
              Kỳ thi (Exam)
            </button>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Tên bài tập / kỳ thi</label>
            <input
              type="text"
              required
              value={dlTitle}
              onChange={(e) => setDlTitle(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày bắt đầu</label>
              <input
                type="date"
                value={dlStart}
                onChange={(e) => setDlStart(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Hạn kết thúc</label>
              <input
                type="date"
                required
                value={dlDue}
                onChange={(e) => setDlDue(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-xs outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <textarea
              rows={2}
              value={dlNotes}
              onChange={(e) => setDlNotes(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDlModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white"
            >
              Lưu
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
