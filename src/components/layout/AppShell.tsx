'use client';

import React, { useEffect, useState } from 'react';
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
  PanelLeftClose,
  PanelLeftOpen,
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
import { LeafLogo } from '@/components/ui/LeafLogo';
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
  { href: '/settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: Settings },
];

const MOBILE_NAV = [
  NAV_ITEMS[0], // Lịch
  NAV_ITEMS[1], // Việc
  NAV_ITEMS[2], // Thói quen
  NAV_ITEMS[9], // Chi tiêu
  NAV_ITEMS[10], // Cài đặt
];

const SIDEBAR_KEY = 'personal-dashboard-sidebar-collapsed';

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
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_KEY) === '1');
    } catch {
      // Bỏ qua nếu không đọc được localStorage
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // Bỏ qua
      }
      return next;
    });
  };

  if (pathname === '/login') {
    return <div className="min-h-screen">{children}</div>;
  }

  const currentBg = pageBackgrounds[pathname];
  const overlayRgb = theme === 'dark' ? '10, 15, 14' : '242, 246, 245';

  return (
    <div className="relative flex min-h-screen text-[var(--text)]">
      {/* Hình nền bao trọn TOÀN MÀN HÌNH (phía sau cả thanh điều hướng Liquid Glass) */}
      {currentBg && (
        <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
          <div
            className="h-full w-full bg-cover bg-center transition-all duration-500"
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

      {/* Thanh điều hướng Liquid Glass nổi bên trái (máy tính) */}
      <aside
        className={cn(
          'liquid-glass sticky top-3 z-20 m-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-3xl transition-[width] duration-300 ease-out lg:flex',
          collapsed ? 'w-[74px]' : 'w-56'
        )}
      >
        <div
          className={cn(
            'flex items-center border-b px-3 py-3.5',
            collapsed ? 'flex-col gap-2' : 'justify-between gap-2'
          )}
        >
          <Link
            href="/"
            className={cn('flex items-center gap-2.5 overflow-hidden', collapsed && 'justify-center')}
            title="LEAF - Work & Life & Passion"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white shadow-sm">
              <LeafLogo className="h-6 w-6" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight">LEAF</div>
                <div className="truncate text-[9px] text-[var(--text-muted)]">
                  Work &amp; Life &amp; Passion
                </div>
              </div>
            )}
          </Link>

          <div className={cn('flex items-center gap-1', collapsed && 'flex-col')}>
            {storageMode === 'supabase' && !collapsed && (
              <button
                type="button"
                onClick={() => void syncNow()}
                title="Đồng bộ ngay"
                aria-label="Đồng bộ ngay"
                className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--accent)]"
              >
                <RefreshCw
                  className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin text-[var(--accent)]')}
                />
              </button>
            )}
            <button
              type="button"
              onClick={toggleCollapsed}
              title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn chỉ còn icon'}
              aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn chỉ còn icon'}
              className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mỗi mục chỉ chiếm đúng diện tích của ô đó (w-fit) */}
        <nav
          className={cn(
            'flex flex-1 flex-col gap-1 overflow-y-auto px-2.5 py-3',
            collapsed ? 'items-center' : 'items-start'
          )}
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={cn(
                  'liquid-pill inline-flex items-center rounded-2xl text-sm',
                  collapsed
                    ? 'h-10 w-10 justify-center'
                    : 'w-fit max-w-full gap-2.5 px-3 py-2',
                  active
                    ? 'bg-[var(--accent-soft)] font-medium text-[var(--accent)] shadow-xs ring-1 ring-[var(--accent)]/25'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div
          className={cn(
            'flex flex-col gap-1.5 border-t p-2.5',
            collapsed ? 'items-center' : 'items-start'
          )}
        >
          <button
            type="button"
            onClick={() => setBgModalOpen(true)}
            title="Hình nền"
            className={cn(
              'liquid-pill inline-flex items-center rounded-2xl text-xs text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
              collapsed ? 'h-10 w-10 justify-center' : 'w-fit gap-2 px-3 py-2'
            )}
          >
            <ImageIcon className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Hình nền</span>}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
            className={cn(
              'liquid-pill inline-flex items-center rounded-2xl text-xs text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]',
              collapsed ? 'h-10 w-10 justify-center' : 'w-fit gap-2 px-3 py-2'
            )}
          >
            {theme === 'dark' ? (
              <Moon className="h-4 w-4 shrink-0" />
            ) : (
              <Sun className="h-4 w-4 shrink-0" />
            )}
            {!collapsed && <span>{theme === 'dark' ? 'Tối' : 'Sáng'}</span>}
          </button>

          {storageMode === 'supabase' && collapsed && (
            <button
              type="button"
              onClick={() => void syncNow()}
              title="Đồng bộ ngay"
              aria-label="Đồng bộ ngay"
              className="liquid-pill inline-flex h-10 w-10 items-center justify-center rounded-2xl text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--accent)]"
            >
              <RefreshCw
                className={cn('h-4 w-4', isSyncing && 'animate-spin text-[var(--accent)]')}
              />
            </button>
          )}

          {userEmail &&
            (collapsed ? (
              <button
                type="button"
                onClick={signOut}
                title={`Đăng xuất (${userEmail})`}
                aria-label="Đăng xuất"
                className="liquid-pill inline-flex h-10 w-10 items-center justify-center rounded-2xl text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex w-full items-center justify-between gap-2 rounded-2xl bg-[var(--surface-muted)] px-3 py-1.5">
                <span className="truncate text-[11px] text-[var(--text-muted)]">{userEmail}</span>
                <button
                  type="button"
                  onClick={signOut}
                  title="Đăng xuất"
                  className="text-[var(--text-muted)] hover:text-rose-600"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
        </div>
      </aside>

      {/* Khu vực nội dung chính */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Thanh đầu trang Liquid Glass trên di động */}
        <header className="liquid-glass sticky top-2 z-30 mx-2.5 mt-2 flex items-center justify-between rounded-2xl px-3.5 py-2 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
              <LeafLogo className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-bold tracking-tight">LEAF</div>
              <div className="text-[9px] text-[var(--text-muted)]">Work &amp; Life &amp; Passion</div>
            </div>
          </Link>
          <div className="flex items-center gap-1">
            {storageMode === 'supabase' && (
              <button
                type="button"
                onClick={() => void syncNow()}
                className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                aria-label="Đồng bộ ngay"
              >
                <RefreshCw className={cn('h-4 w-4', isSyncing && 'animate-spin text-[var(--accent)]')} />
              </button>
            )}
            <Link
              href="/sleep"
              className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              title="Giấc ngủ"
            >
              <Moon className="h-4 w-4" />
            </Link>
            <Link
              href="/study"
              className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              title="Học tập"
            >
              <BookOpen className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setBgModalOpen(true)}
              className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              aria-label="Hình nền"
            >
              <ImageIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="liquid-pill rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
              aria-label="Đổi giao diện"
            >
              {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Dải nhắc sự kiện trên Lịch */}
        {activeEventReminders.length > 0 && (
          <div className="liquid-glass mx-3 mt-2 rounded-2xl border-sky-300/60 bg-sky-500/10 px-4 py-2 text-xs text-sky-900 dark:text-sky-100">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Nhắc lịch ({formatReminderOffset(activeEventReminders[0].offsetMinutes)}):{' '}
                  <strong>{activeEventReminders[0].event.title}</strong>
                  {activeEventReminders.length > 1 && ` (+${activeEventReminders.length - 1})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissEventReminder(activeEventReminders[0].key)}
                className="rounded-lg px-2 py-0.5 font-medium underline hover:opacity-80"
              >
                Đã xem
              </button>
            </div>
          </div>
        )}

        {/* Dải nhắc nhở việc đến hạn */}
        {activeReminders.length > 0 && (
          <div className="liquid-glass mx-3 mt-2 rounded-2xl border-amber-300/60 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-100">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Nhắc việc: <strong>{activeReminders[0].title}</strong>
                  {activeReminders.length > 1 && ` (+${activeReminders.length - 1})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => dismissReminder(activeReminders[0].id)}
                className="rounded-lg px-2 py-0.5 font-medium underline hover:opacity-80"
              >
                Đã xem
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 pb-24 lg:pb-6">{children}</main>
      </div>

      <PageBackgroundControl
        pathname={pathname}
        open={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
      />

      {/* Thanh đồng hồ Pomodoro nổi toàn cục */}
      {(pomodoro.isRunning || pomodoro.secondsLeft < pomodoro.totalSeconds) &&
        pathname !== '/pomodoro' && (
          <div className="liquid-glass fixed bottom-24 right-4 z-40 flex items-center gap-3 rounded-full px-4 py-2 lg:bottom-5">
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
              className="liquid-pill rounded-full bg-[var(--accent)] p-1.5 text-white hover:opacity-90"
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
                'animate-pop-in liquid-glass flex items-start justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs',
                toast.tone === 'success' && 'border-emerald-300/70 text-emerald-900 dark:text-emerald-100',
                toast.tone === 'error' && 'border-rose-300/70 text-rose-900 dark:text-rose-100',
                toast.tone === 'info' && 'text-[var(--text)]'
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

      {/* Thanh điều hướng đáy Liquid Glass nổi trên điện thoại */}
      <nav className="liquid-glass fixed inset-x-3 bottom-3 z-30 flex items-center justify-around rounded-3xl px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden">
        {MOBILE_NAV.map((item) => {
          const active =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'liquid-pill flex w-fit flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 text-[10px]',
                active
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'text-[var(--text-muted)]'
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
