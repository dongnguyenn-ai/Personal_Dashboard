import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { BuiltinEventType, CustomEventType } from '@/types/database';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function formatCurrencyVND(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function formatLocalDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeHHMM(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function toLocalDateTimeInputValue(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

export function fromLocalDateTimeInputValue(value: string): string {
  return new Date(value).toISOString();
}

export interface ResolvedEventTypeConfig {
  label: string;
  defaultMinutes: number;
  hasCost: boolean;
  cardClass: string;
  dotClass: string;
  hex: string;
  isCustom?: boolean;
  hasCustomColor?: boolean;
}

export const BUILTIN_EVENT_TYPES: BuiltinEventType[] = [
  'meditation',
  'workout',
  'meal',
  'fixed_schedule',
  'self_study',
  'sleep',
  'entertainment',
  'personal',
  'work',
  'social',
];

export const EVENT_TYPE_CONFIG: Record<BuiltinEventType, ResolvedEventTypeConfig> = {
  meditation: {
    label: 'Tập thiền',
    defaultMinutes: 10,
    hasCost: false,
    cardClass:
      'bg-[#E6F2EE] border-[#B8D9CE] text-[#1E4A3E] dark:bg-[#193029] dark:border-[#2B5448] dark:text-[#CBE6DC]',
    dotClass: 'bg-[#3D8B74]',
    hex: '#3D8B74',
  },
  workout: {
    label: 'Tập thể dục',
    defaultMinutes: 60,
    hasCost: true,
    cardClass:
      'bg-[#FCEEE4] border-[#F0CFB6] text-[#6B3716] dark:bg-[#352218] dark:border-[#5B3A28] dark:text-[#F5D8C2]',
    dotClass: 'bg-[#D97736]',
    hex: '#D97736',
  },
  meal: {
    label: 'Bữa ăn',
    defaultMinutes: 30,
    hasCost: true,
    cardClass:
      'bg-[#FDF6DD] border-[#EEDB9B] text-[#5D460B] dark:bg-[#332A12] dark:border-[#574820] dark:text-[#F3E2AD]',
    dotClass: 'bg-[#D4A017]',
    hex: '#D4A017',
  },
  fixed_schedule: {
    label: 'Lịch học / làm cố định',
    defaultMinutes: 90,
    hasCost: true,
    cardClass:
      'bg-[#E8F0FA] border-[#C1D5F0] text-[#1E3A5F] dark:bg-[#1A283A] dark:border-[#2D4663] dark:text-[#C8DBF2]',
    dotClass: 'bg-[#3B73B9]',
    hex: '#3B73B9',
  },
  self_study: {
    label: 'Thời gian tự học',
    defaultMinutes: 60,
    hasCost: true,
    cardClass:
      'bg-[#F0EBFA] border-[#D3C5EE] text-[#3B2667] dark:bg-[#271F3A] dark:border-[#423561] dark:text-[#DACFF2]',
    dotClass: 'bg-[#7C5AC2]',
    hex: '#7C5AC2',
  },
  sleep: {
    label: 'Giấc ngủ',
    defaultMinutes: 450,
    hasCost: false,
    cardClass:
      'bg-[#EAECEF] border-[#CFD5DD] text-[#334155] dark:bg-[#212730] dark:border-[#3A4352] dark:text-[#D5DCE6]',
    dotClass: 'bg-[#64748B]',
    hex: '#64748B',
  },
  entertainment: {
    label: 'Giải trí',
    defaultMinutes: 60,
    hasCost: true,
    cardClass:
      'bg-[#FDEBF3] border-[#F6C4DA] text-[#7D244C] dark:bg-[#381C29] dark:border-[#5E3046] dark:text-[#F6CFE1]',
    dotClass: 'bg-[#DB2777]',
    hex: '#DB2777',
  },
  personal: {
    label: 'Cá nhân',
    defaultMinutes: 60,
    hasCost: true,
    cardClass:
      'bg-[#E6F7F7] border-[#B2E2E2] text-[#155252] dark:bg-[#162F30] dark:border-[#275153] dark:text-[#BCE7E7]',
    dotClass: 'bg-[#0D9488]',
    hex: '#0D9488',
  },
  work: {
    label: 'Công việc',
    defaultMinutes: 90,
    hasCost: true,
    cardClass:
      'bg-[#ECF0FE] border-[#C5D2FB] text-[#22347A] dark:bg-[#1D2442] dark:border-[#313D6B] dark:text-[#CED9FA]',
    dotClass: 'bg-[#4F46E5]',
    hex: '#4F46E5',
  },
  social: {
    label: 'Gặp gỡ',
    defaultMinutes: 90,
    hasCost: true,
    cardClass:
      'bg-[#FEEFE9] border-[#F8CDBB] text-[#7A3116] dark:bg-[#382119] dark:border-[#5F392A] dark:text-[#F9D5C6]',
    dotClass: 'bg-[#EA580C]',
    hex: '#EA580C',
  },
};

export function getEventTypeConfig(
  eventType: string,
  customTypes: CustomEventType[] = [],
  colorOverrides?: Record<string, string>
): ResolvedEventTypeConfig {
  const overrideHex = colorOverrides?.[eventType];
  if (eventType in EVENT_TYPE_CONFIG) {
    const base = EVENT_TYPE_CONFIG[eventType as BuiltinEventType];
    if (overrideHex) {
      return { ...base, hex: overrideHex, hasCustomColor: true };
    }
    return base;
  }
  const custom = customTypes.find((c) => c.id === eventType);
  if (custom) {
    const hex = overrideHex || custom.color || '#6366f1';
    return {
      label: custom.label,
      defaultMinutes: custom.defaultMinutes || 60,
      hasCost: custom.hasCost,
      cardClass:
        'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text)]',
      dotClass: 'bg-[var(--accent)]',
      hex,
      isCustom: true,
      hasCustomColor: Boolean(overrideHex),
    };
  }
  return {
    label: eventType || 'Sự kiện',
    defaultMinutes: 60,
    hasCost: true,
    cardClass:
      'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--text)]',
    dotClass: 'bg-[#6366f1]',
    hex: overrideHex || '#6366f1',
    isCustom: true,
    hasCustomColor: Boolean(overrideHex),
  };
}

/**
 * Chuẩn hóa chuỗi mã màu hex (chấp nhận có/không có dấu #, 3 hoặc 6 ký tự) thành "#RRGGBB".
 */
export function normalizeHexColor(raw: string): string | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  return null;
}

/**
 * Sắp xếp danh sách mã loại sự kiện theo thứ tự người dùng đã lưu,
 * giữ nguyên các mã hợp lệ còn tồn tại và nối các mã mới vào cuối.
 */
export function orderEventTypeIds(
  allIds: string[],
  savedOrder?: string[] | null
): string[] {
  const uniqueAll: string[] = [];
  const allSet = new Set<string>();
  for (const id of allIds) {
    if (!allSet.has(id)) {
      allSet.add(id);
      uniqueAll.push(id);
    }
  }
  if (!Array.isArray(savedOrder) || savedOrder.length === 0) {
    return uniqueAll;
  }
  const result: string[] = [];
  const placed = new Set<string>();
  for (const id of savedOrder) {
    if (allSet.has(id) && !placed.has(id)) {
      placed.add(id);
      result.push(id);
    }
  }
  for (const id of uniqueAll) {
    if (!placed.has(id)) {
      result.push(id);
    }
  }
  return result;
}

export const WORKOUT_SPORT_PRESETS = [
  'Bóng rổ',
  'Tập gym',
  'Chạy bộ',
  'Đánh cầu lông',
  'Bơi lội',
  'Đạp xe',
  'Yoga',
];

/**
 * Nén ảnh ở phía trình duyệt để tiết kiệm dung lượng bộ nhớ và gửi Gemini AI nhanh hơn.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Kiểm tra đường dẫn tệp bên ngoài có phải http/https an toàn hay không.
 */
export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
