import type { SleepQuality } from '@/types/database';

export const SLEEP_QUALITY_META: Record<
  SleepQuality,
  { label: string; shortLabel: string; badgeClass: string; color: string }
> = {
  on_time_enough: {
    label: 'Ngủ đủ giấc đúng giờ',
    shortLabel: 'Đủ giấc · Đúng giờ',
    badgeClass:
      'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-900',
    color: '#10b981',
  },
  late_enough: {
    label: 'Ngủ đủ giấc không đúng giờ',
    shortLabel: 'Đủ giấc · Muộn',
    badgeClass:
      'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-900',
    color: '#f59e0b',
  },
  on_time_short: {
    label: 'Ngủ đúng giờ chưa đủ giấc',
    shortLabel: 'Thiếu giấc · Đúng giờ',
    badgeClass:
      'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-900',
    color: '#0ea5e9',
  },
  late_short: {
    label: 'Ngủ không đúng giờ không đủ giấc',
    shortLabel: 'Thiếu giấc · Muộn',
    badgeClass:
      'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-900',
    color: '#f43f5e',
  },
};

/**
 * Lấy ngày thức dậy (YYYY-MM-DD) theo giờ địa phương của đối tượng Date để gom nhóm thống kê
 * kể cả khi giấc ngủ bắt đầu vào tối hôm trước và kết thúc sau 00:00.
 */
export function computeWakeDate(endAtIso: string): string {
  const dt = new Date(endAtIso);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Chuyển chuỗi giờ HH:MM thành số phút tính từ 12:00 trưa (mốc trung tâm 720)
 * để so sánh chính xác các giờ ngủ vắt qua nửa đêm (ví dụ 23:30 và 00:30).
 */
function toBedtimeScaleMinutes(hours: number, minutes: number): number {
  const total = hours * 60 + minutes;
  // Mọi mốc trước 12:00 trưa được xem là sau nửa đêm của cùng một buổi tối
  return total < 720 ? total + 1440 : total;
}

/**
 * Tự động phân loại giấc ngủ thành 1 trong 4 trạng thái dựa trên mục tiêu giờ đi ngủ
 * (cho phép dung sai 15 phút) và mục tiêu tổng thời lượng ngủ.
 */
export function classifySleepQuality(
  startAtIso: string,
  endAtIso: string,
  targetBedtimeHHMM = '23:30',
  targetSleepHours = 7.5,
  toleranceMinutes = 15
): SleepQuality {
  const start = new Date(startAtIso);
  const end = new Date(endAtIso);
  const durationHours = Math.max(0, (end.getTime() - start.getTime()) / 3_600_000);

  const [tH, tM] = targetBedtimeHHMM.split(':').map((v) => Number(v) || 0);
  const actualBedMin = toBedtimeScaleMinutes(start.getHours(), start.getMinutes());
  const targetBedMin = toBedtimeScaleMinutes(tH, tM);

  const onTime = actualBedMin <= targetBedMin + toleranceMinutes;
  const enoughSleep = durationHours >= targetSleepHours;

  if (onTime && enoughSleep) return 'on_time_enough';
  if (!onTime && enoughSleep) return 'late_enough';
  if (onTime && !enoughSleep) return 'on_time_short';
  return 'late_short';
}

/**
 * Tính thời lượng ngủ theo giờ (làm tròn 1 chữ số thập phân).
 */
export function getSleepDurationHours(startAtIso: string, endAtIso: string): number {
  const ms = Math.max(0, new Date(endAtIso).getTime() - new Date(startAtIso).getTime());
  return Math.round((ms / 3_600_000) * 10) / 10;
}
