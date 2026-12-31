'use client';

import React from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePomodoro, type PomodoroPhase } from '@/components/providers/PomodoroProvider';
import { cn, formatTimeHHMM } from '@/lib/utils';

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: 'Tập trung sâu',
  short_break: 'Nghỉ ngắn',
  long_break: 'Nghỉ dài',
};

export default function PomodoroPage() {
  const { courses, tasks, pomodoroSessions } = useAppData();
  const pomo = usePomodoro();

  const minutes = Math.floor(pomo.secondsLeft / 60);
  const seconds = pomo.secondsLeft % 60;
  const progress =
    pomo.totalSeconds > 0
      ? ((pomo.totalSeconds - pomo.secondsLeft) / pomo.totalSeconds) * 100
      : 0;
  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progress / 100) * circumference;

  const openTasks = tasks.filter((t) => t.status !== 'done');

  return (
    <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight">Đồng hồ tập trung Pomodoro</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Khi hoàn thành một phiên, hệ thống tự động ghép vào khối &quot;Thời gian tự học&quot; trên Lịch (hoặc tạo khối mới nếu chưa có)
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        {/* Vòng tròn đồng hồ */}
        <div className="flex flex-col items-center rounded-2xl border bg-[var(--surface)] p-6">
          <div className="mb-5 grid w-full max-w-xs grid-cols-3 rounded-xl bg-[var(--surface-muted)] p-1 text-xs">
            {(Object.keys(PHASE_LABELS) as PomodoroPhase[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => pomo.switchPhase(p)}
                className={cn(
                  'rounded-lg py-1.5 font-medium transition',
                  pomo.phase === p
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                )}
              >
                {PHASE_LABELS[p]}
              </button>
            ))}
          </div>

          <div className="relative flex h-64 w-64 items-center justify-center">
            <svg className="h-64 w-64 -rotate-90" viewBox="0 0 260 260">
              <circle
                cx="130"
                cy="130"
                r={radius}
                strokeWidth="10"
                fill="none"
                className="stroke-[var(--surface-muted)]"
              />
              <circle
                cx="130"
                cy="130"
                r={radius}
                strokeWidth="10"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={cn(
                  'transition-all duration-500',
                  pomo.phase === 'focus' ? 'stroke-[#7c5ac2]' : 'stroke-emerald-500'
                )}
              />
            </svg>
            <div className="absolute text-center">
              <div className="text-5xl font-bold tabular-nums tracking-tight">
                {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
              </div>
              <div className="mt-1 text-xs text-[var(--text-muted)]">
                {PHASE_LABELS[pomo.phase]} · Vòng {pomo.completedRounds + 1}
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={pomo.isRunning ? pomo.pause : pomo.start}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-7 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-90"
            >
              {pomo.isRunning ? (
                <>
                  <Pause className="h-4 w-4" /> Tạm dừng
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Bắt đầu
                </>
              )}
            </button>
            <button
              type="button"
              onClick={pomo.reset}
              className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Đặt lại
            </button>
            {pomo.phase === 'focus' && (
              <button
                type="button"
                onClick={pomo.completeEarly}
                title="Ghi nhận hoàn thành ngay lên Lịch"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
              >
                <Save className="h-3.5 w-3.5" /> Lưu phiên ngay
              </button>
            )}
          </div>

          {/* Cài đặt nhanh thời lượng */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t pt-4 text-xs">
            <span className="text-[var(--text-muted)]">Cấu hình nhanh:</span>
            {[
              { label: '25 / 5', f: 25, s: 5, l: 15 },
              { label: '50 / 10', f: 50, s: 10, l: 20 },
              { label: '15 / 3', f: 15, s: 3, l: 10 },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  pomo.setConfig({ focus: preset.f, shortBreak: preset.s, longBreak: preset.l })
                }
                className={cn(
                  'rounded-full border px-3 py-1 transition',
                  pomo.focusMinutes === preset.f
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                    : 'hover:bg-[var(--surface-muted)]'
                )}
              >
                {preset.label} phút
              </button>
            ))}
          </div>
        </div>

        {/* Gắn ngữ cảnh học tập & lịch sử */}
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border bg-[var(--surface)] p-4">
            <h2 className="text-sm font-semibold">Ngữ cảnh phiên tập trung</h2>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Nhãn phiên học</label>
              <input
                type="text"
                value={pomo.label}
                onChange={(e) => pomo.setLabel(e.target.value)}
                placeholder="Ví dụ: Ôn giải thuật đồ thị"
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-muted)]">Môn học liên kết</label>
              <select
                value={pomo.selectedCourseId}
                onChange={(e) => pomo.setSelectedCourseId(e.target.value)}
                className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
              >
                <option value="">-- Không chọn môn học --</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs text-[var(--text-muted)]">
                Chọn việc trong To-do sẽ làm
              </label>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border p-2">
                {openTasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Không còn việc nào đang mở.</p>
                ) : (
                  openTasks.map((t) => (
                    <label
                      key={t.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-[var(--surface-muted)]"
                    >
                      <input
                        type="checkbox"
                        checked={pomo.selectedTaskIds.includes(t.id)}
                        onChange={() => pomo.toggleSelectedTask(t.id)}
                        className="accent-[var(--accent)]"
                      />
                      <span className="truncate">{t.title}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border bg-[var(--surface)] p-4">
            <h2 className="mb-3 text-sm font-semibold">
              Lịch sử phiên gần đây ({pomodoroSessions.length})
            </h2>
            {pomodoroSessions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Chưa có phiên nào được ghi nhận.</p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {pomodoroSessions.slice(0, 12).map((session) => {
                  const course = courses.find((c) => c.id === session.course_id);
                  return (
                    <div
                      key={session.id}
                      className="flex items-start justify-between gap-2 rounded-lg border p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#7c5ac2]" />
                          <span className="truncate">{session.label}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {formatTimeHHMM(session.started_at)}–{formatTimeHHMM(session.ended_at)}
                          {course ? ` · ${course.name}` : ''}
                        </div>
                      </div>
                      <span className="shrink-0 font-semibold">{session.focus_minutes}p</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
