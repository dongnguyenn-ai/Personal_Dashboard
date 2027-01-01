'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAppData } from '@/components/providers/AppDataProvider';

export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';

interface PomodoroContextValue {
  phase: PomodoroPhase;
  isRunning: boolean;
  secondsLeft: number;
  totalSeconds: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  selectedCourseId: string;
  selectedTaskIds: string[];
  label: string;
  completedRounds: number;
  setConfig: (next: { focus?: number; shortBreak?: number; longBreak?: number }) => void;
  setSelectedCourseId: (courseId: string) => void;
  toggleSelectedTask: (taskId: string) => void;
  setLabel: (label: string) => void;
  switchPhase: (phase: PomodoroPhase) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  completeEarly: () => void;
}

const PomodoroContext = createContext<PomodoroContextValue | null>(null);

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const { profile, recordPomodoroSession, pushToast } = useAppData();

  const [focusMinutes, setFocusMinutes] = useState(profile.pomodoro_focus_minutes || 25);
  const [shortBreakMinutes, setShortBreakMinutes] = useState(
    profile.pomodoro_short_break_minutes || 5
  );
  const [longBreakMinutes, setLongBreakMinutes] = useState(
    profile.pomodoro_long_break_minutes || 15
  );
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState((profile.pomodoro_focus_minutes || 25) * 60);

  // Đồng bộ lại thời lượng mặc định khi dữ liệu hồ sơ từ Supabase nạp xong
  useEffect(() => {
    if (isRunning) return;
    const f = profile.pomodoro_focus_minutes || 25;
    const s = profile.pomodoro_short_break_minutes || 5;
    const l = profile.pomodoro_long_break_minutes || 15;
    setFocusMinutes(f);
    setShortBreakMinutes(s);
    setLongBreakMinutes(l);
    setSecondsLeft((phase === 'focus' ? f : phase === 'short_break' ? s : l) * 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    profile.pomodoro_focus_minutes,
    profile.pomodoro_short_break_minutes,
    profile.pomodoro_long_break_minutes,
  ]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [label, setLabel] = useState('Phiên tập trung');
  const [completedRounds, setCompletedRounds] = useState(0);

  const startedAtRef = useRef<string | null>(null);

  const totalSeconds =
    (phase === 'focus'
      ? focusMinutes
      : phase === 'short_break'
        ? shortBreakMinutes
        : longBreakMinutes) * 60;

  const finishCurrentPhase = useCallback(() => {
    setIsRunning(false);
    const endedAt = new Date().toISOString();

    if (phase === 'focus') {
      const startedAt =
        startedAtRef.current ?? new Date(Date.now() - focusMinutes * 60_000).toISOString();
      recordPomodoroSession({
        course_id: selectedCourseId || null,
        task_ids: selectedTaskIds,
        focus_minutes: focusMinutes,
        started_at: startedAt,
        ended_at: endedAt,
        label: label.trim() || 'Phiên tập trung',
      });
      startedAtRef.current = null;
      setCompletedRounds((r) => r + 1);
      pushToast(
        `Hoàn thành phiên tập trung ${focusMinutes} phút! Đã lưu vào khối Thời gian tự học trên Lịch.`,
        'success'
      );
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('Hoàn thành Pomodoro!', {
            body: 'Nghỉ ngơi một chút trước khi bắt đầu phiên tiếp theo nhé.',
            icon: '/icons/icon.svg',
          });
        } catch {
          // Bỏ qua nếu môi trường không cho phép Notification constructor
        }
      }
      setPhase('short_break');
      setSecondsLeft(shortBreakMinutes * 60);
    } else {
      pushToast('Hết giờ nghỉ! Sẵn sàng cho phiên tập trung mới.', 'info');
      setPhase('focus');
      setSecondsLeft(focusMinutes * 60);
    }
  }, [
    phase,
    focusMinutes,
    shortBreakMinutes,
    selectedCourseId,
    selectedTaskIds,
    label,
    recordPomodoroSession,
    pushToast,
  ]);

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => finishCurrentPhase(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, finishCurrentPhase]);

  const setConfig = useCallback(
    (next: { focus?: number; shortBreak?: number; longBreak?: number }) => {
      const f = next.focus ? Math.max(1, Math.min(180, next.focus)) : focusMinutes;
      const s = next.shortBreak ? Math.max(1, Math.min(60, next.shortBreak)) : shortBreakMinutes;
      const l = next.longBreak ? Math.max(1, Math.min(60, next.longBreak)) : longBreakMinutes;
      setFocusMinutes(f);
      setShortBreakMinutes(s);
      setLongBreakMinutes(l);
      if (!isRunning) {
        if (phase === 'focus') setSecondsLeft(f * 60);
        else if (phase === 'short_break') setSecondsLeft(s * 60);
        else setSecondsLeft(l * 60);
      }
    },
    [focusMinutes, shortBreakMinutes, longBreakMinutes, isRunning, phase]
  );

  const switchPhase = useCallback(
    (nextPhase: PomodoroPhase) => {
      setIsRunning(false);
      startedAtRef.current = null;
      setPhase(nextPhase);
      if (nextPhase === 'focus') setSecondsLeft(focusMinutes * 60);
      else if (nextPhase === 'short_break') setSecondsLeft(shortBreakMinutes * 60);
      else setSecondsLeft(longBreakMinutes * 60);
    },
    [focusMinutes, shortBreakMinutes, longBreakMinutes]
  );

  const start = useCallback(() => {
    if (phase === 'focus' && !startedAtRef.current) {
      startedAtRef.current = new Date().toISOString();
    }
    setIsRunning(true);
  }, [phase]);

  const pause = useCallback(() => {
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    setIsRunning(false);
    startedAtRef.current = null;
    setSecondsLeft(totalSeconds);
  }, [totalSeconds]);

  const toggleSelectedTask = useCallback((taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  }, []);

  return (
    <PomodoroContext.Provider
      value={{
        phase,
        isRunning,
        secondsLeft,
        totalSeconds,
        focusMinutes,
        shortBreakMinutes,
        longBreakMinutes,
        selectedCourseId,
        selectedTaskIds,
        label,
        completedRounds,
        setConfig,
        setSelectedCourseId,
        toggleSelectedTask,
        setLabel,
        switchPhase,
        start,
        pause,
        reset,
        completeEarly: finishCurrentPhase,
      }}
    >
      {children}
    </PomodoroContext.Provider>
  );
}

export function usePomodoro() {
  const ctx = useContext(PomodoroContext);
  if (!ctx) {
    throw new Error('usePomodoro phải được sử dụng bên trong PomodoroProvider');
  }
  return ctx;
}
