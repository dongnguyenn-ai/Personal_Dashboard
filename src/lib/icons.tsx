'use client';

import React from 'react';
import {
  Apple,
  Bed,
  Bell,
  Bike,
  BookOpen,
  Brain,
  Brush,
  Bus,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Code,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  GraduationCap,
  Heart,
  Home,
  Laptop,
  Leaf,
  Moon,
  Music,
  Pencil,
  Plane,
  Smile,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  Users,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AppIconItem {
  key: string;
  label: string;
  icon: LucideIcon;
}

export const ICON_LIST: AppIconItem[] = [
  { key: 'droplets', label: 'Nước uống', icon: Droplets },
  { key: 'leaf', label: 'Thiền / Thiên nhiên', icon: Leaf },
  { key: 'moon', label: 'Giấc ngủ / Đêm', icon: Moon },
  { key: 'sun', label: 'Buổi sáng', icon: Sun },
  { key: 'book-open', label: 'Đọc sách', icon: BookOpen },
  { key: 'dumbbell', label: 'Tập gym', icon: Dumbbell },
  { key: 'utensils', label: 'Bữa ăn', icon: Utensils },
  { key: 'coffee', label: 'Cà phê', icon: Coffee },
  { key: 'brain', label: 'Tư duy', icon: Brain },
  { key: 'target', label: 'Mục tiêu', icon: Target },
  { key: 'flame', label: 'Thói quen / Nhiệt huyết', icon: Flame },
  { key: 'heart', label: 'Sức khỏe', icon: Heart },
  { key: 'music', label: 'Âm nhạc', icon: Music },
  { key: 'code', label: 'Lập trình', icon: Code },
  { key: 'laptop', label: 'Làm việc', icon: Laptop },
  { key: 'pencil', label: 'Ghi chép', icon: Pencil },
  { key: 'graduation-cap', label: 'Học tập', icon: GraduationCap },
  { key: 'trophy', label: 'Thành tích', icon: Trophy },
  { key: 'star', label: 'Nổi bật', icon: Star },
  { key: 'bell', label: 'Nhắc nhở', icon: Bell },
  { key: 'calendar', label: 'Lịch trình', icon: Calendar },
  { key: 'clock', label: 'Thời gian', icon: Clock },
  { key: 'wallet', label: 'Tài chính', icon: Wallet },
  { key: 'bike', label: 'Đạp xe', icon: Bike },
  { key: 'footprints', label: 'Chạy bộ / Đi bộ', icon: Footprints },
  { key: 'bed', label: 'Nghỉ ngơi', icon: Bed },
  { key: 'apple', label: 'Dinh dưỡng', icon: Apple },
  { key: 'smile', label: 'Tâm trạng', icon: Smile },
  { key: 'sparkles', label: 'Cảm hứng', icon: Sparkles },
  { key: 'brush', label: 'Sáng tạo', icon: Brush },
  { key: 'camera', label: 'Chụp ảnh', icon: Camera },
  { key: 'plane', label: 'Du lịch', icon: Plane },
  { key: 'bus', label: 'Di chuyển', icon: Bus },
  { key: 'home', label: 'Ở nhà', icon: Home },
  { key: 'users', label: 'Gặp gỡ', icon: Users },
  { key: 'check-circle', label: 'Hoàn thành', icon: CheckCircle2 },
];

const ICON_MAP = new Map<string, LucideIcon>(ICON_LIST.map((item) => [item.key, item.icon]));

export function renderAppIcon(
  key: string | null | undefined,
  className = 'h-3.5 w-3.5'
): React.ReactNode {
  if (!key) return null;
  const Icon = ICON_MAP.get(key);
  if (!Icon) return null;
  return <Icon className={className} />;
}

export const GOOGLE_EVENT_COLORS: Array<{ name: string; hex: string }> = [
  { name: 'Tomato', hex: '#D50000' },
  { name: 'Flamingo', hex: '#E67C73' },
  { name: 'Tangerine', hex: '#F4511E' },
  { name: 'Banana', hex: '#F6BF26' },
  { name: 'Sage', hex: '#33B679' },
  { name: 'Basil', hex: '#0B8043' },
  { name: 'Peacock', hex: '#039BE5' },
  { name: 'Blueberry', hex: '#3F51B5' },
  { name: 'Lavender', hex: '#7986CB' },
  { name: 'Grape', hex: '#8E24AA' },
  { name: 'Graphite', hex: '#616161' },
];

/**
 * Tính màu chữ tương phản (trắng hoặc đen) trên nền mã màu hex bất kỳ.
 */
export function getContrastTextColor(hex: string): '#ffffff' | '#1c1f1e' {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#ffffff';
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1c1f1e' : '#ffffff';
}

interface IconPickerProps {
  value: string | null | undefined;
  onChange: (key: string | null) => void;
  allowClear?: boolean;
  accentColor?: string;
}

export function IconPicker({
  value,
  onChange,
  allowClear = true,
  accentColor,
}: IconPickerProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-1.5 rounded-xl border bg-[var(--surface-muted)]/40 p-2">
        {allowClear && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={cn(
              'flex h-8 items-center rounded-lg border px-2 text-[11px] transition',
              !value
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
            )}
          >
            Không
          </button>
        )}
        {ICON_LIST.map((item) => {
          const Icon = item.icon;
          const active = value === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              title={item.label}
              aria-label={item.label}
              style={
                active && accentColor
                  ? { borderColor: accentColor, backgroundColor: `${accentColor}22`, color: accentColor }
                  : undefined
              }
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-lg border transition-transform hover:scale-105',
                active
                  ? !accentColor &&
                      'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] ring-1 ring-[var(--accent)]/40'
                  : 'bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
