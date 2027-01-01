'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  Droplets,
  Flame,
  Image as ImageIcon,
  Leaf,
  LogOut,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sun,
  Target,
  Timer,
  Wallet,
  X,
} from 'lucide-react';
import { useTheme } from '@/components/providers/ThemeProvider';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePomodoro } from '@/components/providers/PomodoroProvider';
import { PageBackgroundControl } from '@/components/layout/PageBackgroundControl';
import { formatReminderOffset } from '@/lib/domain/calendar-drag';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Lịch trung tâm', shortLabel: 'Lịch', icon: Calendar },
  { href: '/tasks', label: 'Việc cần làm', shortLabel: 'Việc', icon: CheckSquare },
  { href: '/habits', label: 'Thói quen', shortLabel: 'Thói quen', icon: Flame },
  { href: '/sleep', label: 'Giấc ngủ', shortLabel: 'Giấc ngủ', icon: Moon },
  { href: '/study', label: 'Học tập', shortLabel: 'Học tập', icon: BookOpen },
  { href: '/planner', label: 'Kế hoạch 12 tuần', shortLabel: '12 tuần', icon: Target },
  { href: '/pomodoro', label: 'Pomodoro', shortLabel: 'Tập trung', icon: Timer },
  { href: '/nutrition', label: 'Bữa ăn & Nước', shortLabel: 'Dinh dưỡng', icon: Droplets },
  { href: '/meditation', label: 'Tập thiền', shortLabel: 'Thiền', icon: Leaf },
  { href: '/finance', label: 'Chi tiêu', shortLabel: 'Chi tiêu', icon: Wallet },
  { href: '/settings', label: 'Cài đặt & Kết nối', shortLabel: 'Cài đặt', icon: Settings },
];

const MOBILE_NAV = [
  NAV_ITEMS[0], // Lịch
  NAV_ITEMS[1], // Việc
  NAV_ITEMS[2], // Thói quen
  NAV_ITEMS[9], // Chi tiêu
  NAV_ITEMS[10], // Cài đặt
];

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const {
    storageMode,
    isSyncing,
    syncNow,
    userEmail,
    toasts,
    dismissToast,
    activeReminders,
    dismissReminder,
    activeEventReminders,
    dismissEventReminder,
    pageBackgrounds,
    signOut,
  } = useAppData();
  const pomodoro = usePomodoro();
  const [bgModalOpen, setBgModalOpen] = useState(false);

  // Trang đăng nhập dùng khung riêng gọn tối giản
  if (pathname === '/login') {
    return <div className="min-h-screen bg-[var(--bg)]">{children}</div>;
  }

  const isMeditation = pathname === '/meditation';
  const currentBg = pageBackgrounds[pathname];
  const overlayRgb = theme === 'dark' ? '18, 21, 20' : '248, 248, 245';

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Thanh bên máy tính */}
      <aside
        className={cn(
          'hidden w-60 shrink-0 flex-col border-r bg-[var(--surface)] lg:flex',
          isMeditation && 'border-emerald-200/60 bg-[#f1f6f3] dark:border-emerald-950 dark:bg-[#0d1814]'
        )}
      >
        <div className="flex items-center gap-2.5 border-b px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2f6f5e] text-white shadow-sm">
            <Calendar className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">Nhịp Sống</div>
            <div className="truncate text-[11px] text-[var(--text-muted)]">
              {storageMode === 'supabase' ? 'Đã kết nối đám mây' : 'Chế độ lưu cục bộ'}
            </div>
          </div>
          {storageMode === 'supabase' && (
            <button
              type="button"
              onClick={() => void syncNow()}
              title="Đồng bộ ngay từ đám mây"
              aria-label="Đồng bộ ngay"
              className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--accent)]"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin text-[var(--accent)]')} />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition',
                  active
                    ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t p-3">
          <button
            type="button"
            onClick={() => setBgModalOpen(true)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <span>Hình nền trang này</span>
            <ImageIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <span>{theme === 'dark' ? 'Giao diện tối' : 'Giao diện sáng'}</span>
            {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {userEmail && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-muted)] px-3 py-2">
              <span className="truncate text-xs text-[var(--text-muted)]">{userEmail}</span>
              <button
                type="button"
                onClick={signOut}
                title="Đăng xuất"
                className="text-[var(--text-muted)] hover:text-rose-600"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Khu vực nội dung chính */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Lớp hình nền riêng theo từng trang */}
        {currentBg && (
          <div className="pointer-events-none fixed inset-0 z-0 lg:left-60" aria-hidden="true">
            <div
              className="h-full w-full bg-cover bg-center transition-all duration-300"
              style={
                currentBg.kind === 'image'
                  ? { backgroundImage: `url(${currentBg.value})` }
                  : { background: currentBg.value }
              }
            />
            <div
              className="absolute inset-0 transition-colors duration-300"
              style={{ backgroundColor: `rgba(${overlayRgb}, ${currentBg.overlayOpacity})` }}
            />
          </div>
        )}

        {/* Thanh đầu trang gọn trên di động */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-[var(--surface)]/95 px-4 py-2.5 backdrop-blur lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#2f6f5e] text-white">
              <Calendar className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold">Nhịp Sống</span>
          </Link>
          <div className="flex items-center gap-1">
            <Link
              href="/sleep"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              title="Giấc ngủ"
            >
              <Moon className="h-4 w-4" />
            </Link>
            <Link
              href="/study"
              className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
            >
              Học tập
            </Link>
            <button
              type="button"
              onClick={() => setBgModalOpen(true)}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              title="Đổi hình nền trang"
              aria-label="Đổi hình nền trang"
            >
              <ImageIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              aria-label="Đổi giao diện"
            >
              {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Dải nhắc sự kiện trên Lịch */}
        {activeEventReminders.length > 0 && (
          <div className="relative z-20 border-b border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-200">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Nhắc lịch ({formatReminderOffset(activeEventReminders[0].offsetMinutes)}):{' '}
                  <strong>{activeEventReminders[0].event.title}</strong>
                  {activeEventReminders.length > 1 && ` (+${activeEventReminders.length - 1} lịch khác)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissEventReminder(activeEventReminders[0].key)}
                className="rounded px-2 py-0.5 font-medium underline hover:opacity-80"
              >
                Đã xem
              </button>
            </div>
          </div>
        )}

        {/* Dải nhắc nhở việc đến hạn */}
        {activeReminders.length > 0 && (
          <div className="relative z-20 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Nhắc việc: <strong>{activeReminders[0].title}</strong>
                  {activeReminders.length > 1 && ` (+${activeReminders.length - 1} việc khác)`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissReminder(activeReminders[0].id)}
                className="rounded px-2 py-0.5 font-medium underline hover:opacity-80"
              >
                Đã xem
              </button>
            </div>
          </div>
        )}

        {/* Dải thông báo nhẹ khi đang dùng chế độ cục bộ */}
        {storageMode === 'local' && pathname === '/' && (
          <div className="relative z-20 border-b bg-[var(--accent-soft)]/80 px-4 py-1.5 text-[11px] text-[var(--accent)]">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
              <span>
                Đang chạy ở <strong>chế độ lưu cục bộ trên trình duyệt</strong> (kèm dữ liệu mẫu để dùng thử trọn bộ tính năng).
              </span>
              <Link href="/settings" className="font-medium underline">
                Hướng dẫn kết nối Supabase & AI
              </Link>
            </div>
          </div>
        )}

        <main className="relative z-10 flex-1 pb-20 lg:pb-6">{children}</main>
      </div>

      <PageBackgroundControl
        pathname={pathname}
        open={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
      />

      {/* Thanh đồng hồ Pomodoro nổi toàn cục khi đang chạy ở trang khác */}
      {(pomodoro.isRunning || pomodoro.secondsLeft < pomodoro.totalSeconds) &&
        pathname !== '/pomodoro' && (
          <div className="fixed bottom-20 right-4 z-40 flex items-center gap-3 rounded-full border bg-[var(--surface)] px-4 py-2 shadow-lg lg:bottom-5">
            <Link
              href="/pomodoro"
              className="flex items-center gap-2 text-sm font-semibold tabular-nums"
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  pomodoro.phase === 'focus' ? 'bg-[#7c5ac2]' : 'bg-emerald-500'
                )}
              />
              {formatClock(pomodoro.secondsLeft)}
            </Link>
            <button
              type="button"
              onClick={pomodoro.isRunning ? pomodoro.pause : pomodoro.start}
              className="rounded-full bg-[var(--accent)] p-1.5 text-white hover:opacity-90"
              aria-label={pomodoro.isRunning ? 'Tạm dừng' : 'Tiếp tục'}
            >
              {pomodoro.isRunning ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        )}

      {/* Khay thông báo ngắn (Toast) */}
      {toasts.length > 0 && (
        <div className="fixed right-4 top-16 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 lg:top-4">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={cn(
                'flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs shadow-md',
                toast.tone === 'success' &&
                  'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100',
                toast.tone === 'error' &&
                  'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-100',
                toast.tone === 'info' && 'bg-[var(--surface)] text-[var(--text)]'
              )}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="opacity-70 hover:opacity-100"
                aria-label="Đóng thông báo"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Thanh điều hướng đáy trên điện thoại */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-[var(--surface)]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px]',
                active ? 'font-medium text-[var(--accent)]' : 'text-[var(--text-muted)]'
              )}
            >
              <Icon className="h-4.5 w-4.5" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
