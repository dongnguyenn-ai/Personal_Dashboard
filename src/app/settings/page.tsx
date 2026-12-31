'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  FolderOpen,
  Link2,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { buildObsidianDailyMarkdown } from '@/lib/domain/obsidian-markdown';
import { formatLocalDateStr } from '@/lib/utils';

interface HealthStatus {
  supabase: boolean;
  gemini: boolean;
  googleCalendar: boolean;
  strava: boolean;
  notion: boolean;
}

export default function SettingsPage() {
  const {
    profile,
    events,
    waterLogs,
    transactions,
    tasks,
    pomodoroSessions,
    storageMode,
    updateProfile,
    importExternalWorkouts,
    resetToSampleData,
    clearAllData,
    pushToast,
  } = useAppData();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [waterGoal, setWaterGoal] = useState(profile.daily_water_goal_ml);
  const [calorieGoal, setCalorieGoal] = useState(profile.daily_calorie_goal);
  const [sugarLimit, setSugarLimit] = useState(profile.daily_sugar_limit_g);
  const [targetBedtime, setTargetBedtime] = useState(profile.target_bedtime);
  const [targetSleepHours, setTargetSleepHours] = useState(profile.target_sleep_hours);
  const [staleDays, setStaleDays] = useState(profile.stale_task_days);

  const [exportDate, setExportDate] = useState(formatLocalDateStr());
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [busyProvider, setBusyProvider] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.display_name);
    setWaterGoal(profile.daily_water_goal_ml);
    setCalorieGoal(profile.daily_calorie_goal);
    setSugarLimit(profile.daily_sugar_limit_g);
    setTargetBedtime(profile.target_bedtime);
    setTargetSleepHours(profile.target_sleep_hours);
    setStaleDays(profile.stale_task_days);
  }, [profile]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data?.configured) setHealth(data.configured);
      })
      .catch(() => {});
  }, []);

  const obsidianMarkdown = useMemo(
    () =>
      buildObsidianDailyMarkdown({
        dateStr: exportDate,
        events,
        waterLogs,
        transactions,
        tasks,
        pomodoroSessions,
      }),
    [exportDate, events, waterLogs, transactions, tasks, pomodoroSessions]
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      display_name: displayName.trim() || 'Bạn',
      daily_water_goal_ml: Math.max(500, Number(waterGoal) || 2000),
      daily_calorie_goal: Math.max(800, Number(calorieGoal) || 2100),
      daily_sugar_limit_g: Math.max(0, Number(sugarLimit) || 35),
      target_bedtime: targetBedtime || '23:30',
      target_sleep_hours: Math.max(4, Math.min(12, Number(targetSleepHours) || 7.5)),
      stale_task_days: Math.max(1, Number(staleDays) || 14),
    });
    pushToast('Đã lưu mục tiêu và cài đặt cá nhân.', 'success');
  };

  const handleDownloadObsidian = () => {
    const blob = new Blob([obsidianMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportDate}.md`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast(`Đã tải xuống tệp ${exportDate}.md cho Obsidian.`, 'success');
  };

  const handleWriteObsidianFolder = async () => {
    const picker = (window as unknown as {
      showDirectoryPicker?: () => Promise<{
        getFileHandle: (name: string, opts: { create: boolean }) => Promise<{
          createWritable: () => Promise<{
            write: (data: string) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }>;
    }).showDirectoryPicker;

    if (!picker) {
      pushToast(
        'Trình duyệt hiện tại không hỗ trợ ghi trực tiếp thư mục (hãy dùng Chrome/Edge trên máy tính hoặc bấm Tải tệp .md).',
        'error'
      );
      return;
    }

    try {
      const dirHandle = await picker();
      const fileHandle = await dirHandle.getFileHandle(`${exportDate}.md`, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(obsidianMarkdown);
      await writable.close();
      pushToast(`Đã ghi trực tiếp ${exportDate}.md vào thư mục Obsidian!`, 'success');
    } catch {
      pushToast('Đã hủy thao tác chọn thư mục.', 'info');
    }
  };

  const handleSyncGoogle = async () => {
    setBusyProvider('google');
    try {
      const res = await fetch('/api/integrations/google/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          events: events.slice(0, 20).map((e) => ({
            id: e.id,
            title: e.title,
            start_at: e.start_at,
            end_at: e.end_at,
            journal_note: e.journal_note,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể đồng bộ Google Calendar.', 'error');
        return;
      }
      pushToast(`Đã đẩy ${data.pushed} sự kiện lên Google Calendar.`, 'success');
    } catch {
      pushToast('Lỗi khi đồng bộ Google Calendar.', 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSyncStrava = async () => {
    setBusyProvider('strava');
    try {
      const res = await fetch('/api/integrations/strava/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể đồng bộ Strava.', 'error');
        return;
      }
      const added = importExternalWorkouts(data.events || []);
      pushToast(`Đã kéo thêm ${added} buổi tập mới từ Strava.`, 'success');
    } catch {
      pushToast('Lỗi khi đồng bộ Strava.', 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSyncNotion = async () => {
    setBusyProvider('notion');
    try {
      const res = await fetch('/api/integrations/notion/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Nhật ký ngày ${exportDate}`,
          dateStr: exportDate,
          summary: obsidianMarkdown,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể đẩy dữ liệu sang Notion.', 'error');
        return;
      }
      pushToast('Đã tạo trang nhật ký mới trên Notion!', 'success');
    } catch {
      pushToast('Lỗi khi đẩy dữ liệu sang Notion.', 'error');
    } finally {
      setBusyProvider(null);
    }
  };

  const StatusPill = ({ ok }: { ok?: boolean }) =>
    ok ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
        <CheckCircle2 className="h-3 w-3" /> Đã cấu hình
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
        <AlertCircle className="h-3 w-3" /> Chưa điền khóa
      </span>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-5 sm:px-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Cài đặt cá nhân & Kết nối ngoài</h1>
        <p className="text-xs text-[var(--text-muted)]">
          Cấu hình mục tiêu sức khỏe, quản lý chế độ lưu trữ và đồng bộ với Google Calendar, Strava, Notion, Obsidian
        </p>
      </div>

      {/* Trạng thái hệ thống */}
      <section className="rounded-2xl border bg-[var(--surface)] p-4">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Cloud className="h-4 w-4 text-[var(--accent)]" /> Trạng thái cấu hình hệ thống (.env.local)
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: 'Supabase Cloud', ok: health?.supabase },
            { label: 'Gemini AI API', ok: health?.gemini },
            { label: 'Google Calendar', ok: health?.googleCalendar },
            { label: 'Strava API', ok: health?.strava },
            { label: 'Notion API', ok: health?.notion },
          ].map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-1.5 rounded-xl border bg-[var(--surface-muted)]/40 p-3 text-xs"
            >
              <span className="font-medium">{item.label}</span>
              <StatusPill ok={item.ok} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-[var(--text-muted)]">
          Đang chạy ở chế độ:{' '}
          <strong>{storageMode === 'supabase' ? 'Đám mây Supabase' : 'Lưu cục bộ trên trình duyệt'}</strong>.
          Xem hướng dẫn chi tiết từng bước tại tệp <code>SETUP_MANUAL.md</code> trong thư mục gốc dự án.
        </p>
      </section>

      {/* Mục tiêu cá nhân */}
      <section className="rounded-2xl border bg-[var(--surface)] p-5">
        <h2 className="mb-4 text-sm font-semibold">Mục tiêu sức khỏe & Quy tắc cá nhân</h2>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Tên hiển thị</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mục tiêu nước mỗi ngày (ml)</label>
              <input
                type="number"
                min={500}
                step={100}
                value={waterGoal}
                onChange={(e) => setWaterGoal(Number(e.target.value))}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mục tiêu năng lượng (kcal)</label>
              <input
                type="number"
                min={800}
                step={50}
                value={calorieGoal}
                onChange={(e) => setCalorieGoal(Number(e.target.value))}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Giới hạn đường mỗi ngày (g)</label>
              <input
                type="number"
                min={0}
                value={sugarLimit}
                onChange={(e) => setSugarLimit(Number(e.target.value))}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Giờ đi ngủ mục tiêu</label>
              <input
                type="time"
                value={targetBedtime}
                onChange={(e) => setTargetBedtime(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Thời lượng ngủ mục tiêu (giờ)</label>
              <input
                type="number"
                min={4}
                max={12}
                step={0.5}
                value={targetSleepHours}
                onChange={(e) => setTargetSleepHours(Number(e.target.value))}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Ngưỡng &quot;Việc tồn đọng&quot; (ngày)
              </label>
              <input
                type="number"
                min={1}
                value={staleDays}
                onChange={(e) => setStaleDays(Number(e.target.value))}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Save className="h-3.5 w-3.5" /> Lưu cài đặt
          </button>
        </form>
      </section>

      {/* Kết nối bên thứ 3 (Giai đoạn 4) */}
      <section className="rounded-2xl border bg-[var(--surface)] p-5">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <Link2 className="h-4 w-4 text-[var(--accent)]" /> Đồng bộ ứng dụng bên thứ ba (Giai đoạn 4)
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-xl border p-4 text-xs">
            <div>
              <div className="font-semibold">Google Calendar</div>
              <p className="mt-1 text-[var(--text-muted)]">
                Đẩy các sự kiện có khung giờ từ Lịch trung tâm sang lịch Google của bạn.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="/api/integrations/google/auth"
                className="rounded-lg border px-3 py-1.5 font-medium hover:bg-[var(--surface-muted)]"
              >
                Kết nối
              </a>
              <button
                type="button"
                onClick={handleSyncGoogle}
                disabled={busyProvider === 'google'}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3" /> Đồng bộ
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border p-4 text-xs">
            <div>
              <div className="font-semibold">Strava</div>
              <p className="mt-1 text-[var(--text-muted)]">
                Kéo 10 buổi chạy bộ / đạp xe / tập luyện gần nhất về làm sự kiện Tập thể dục.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="/api/integrations/strava/auth"
                className="rounded-lg border px-3 py-1.5 font-medium hover:bg-[var(--surface-muted)]"
              >
                Kết nối
              </a>
              <button
                type="button"
                onClick={handleSyncStrava}
                disabled={busyProvider === 'strava'}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3" /> Kéo buổi tập
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border p-4 text-xs">
            <div>
              <div className="font-semibold">Notion</div>
              <p className="mt-1 text-[var(--text-muted)]">
                Đẩy bản tóm tắt nhật ký ngày sang một cơ sở dữ liệu Notion được cấp quyền.
              </p>
            </div>
            <div className="mt-4">
              <button
                type="button"
                onClick={handleSyncNotion}
                disabled={busyProvider === 'notion'}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3" /> Đẩy nhật ký ngày {exportDate}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Xuất nhật ký Markdown cho Obsidian */}
      <section className="rounded-2xl border bg-[var(--surface)] p-5">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Xuất Nhật ký chuẩn Markdown cho Obsidian</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Bao gồm đầy đủ thuộc tính YAML đầu trang (nước, calo, chi tiêu, giấc ngủ, Pomodoro) và dòng thời gian chi tiết
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={exportDate}
              onChange={(e) => setExportDate(e.target.value)}
              className="rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none"
            />
            <button
              type="button"
              onClick={handleDownloadObsidian}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" /> Tải tệp .md
            </button>
            <button
              type="button"
              onClick={handleWriteObsidianFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              <FolderOpen className="h-3.5 w-3.5" /> Ghi vào kho Obsidian
            </button>
          </div>
        </div>

        <pre className="max-h-72 overflow-auto rounded-xl border bg-[var(--surface-muted)]/60 p-4 font-mono text-[11px] leading-relaxed">
          {obsidianMarkdown}
        </pre>
      </section>

      {/* Quản lý dữ liệu cục bộ */}
      <section className="rounded-2xl border bg-[var(--surface)] p-5">
        <h2 className="mb-2 text-sm font-semibold">Quản lý dữ liệu dùng thử cục bộ</h2>
        <p className="mb-4 text-xs text-[var(--text-muted)]">
          Dùng hai nút dưới đây khi bạn muốn khôi phục lại bộ dữ liệu mẫu ban đầu hoặc xóa sạch để bắt đầu nhập dữ liệu thật.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={resetToSampleData}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Khôi phục dữ liệu mẫu
          </button>
          <button
            type="button"
            onClick={clearAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-3.5 w-3.5" /> Xóa sạch dữ liệu mẫu
          </button>
        </div>
      </section>
    </div>
  );
}
