'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';
import {
  formatMinutesToHHMM,
  parseFlexibleTimeInput,
} from '@/lib/domain/calendar-drag';
import { cn } from '@/lib/utils';

interface EventTimePickerProps {
  label: string;
  dateValue: string; // YYYY-MM-DD
  timeValue: string; // HH:MM
  onDateChange: (nextDate: string) => void;
  onTimeChange: (nextTime: string) => void;
  quickDurationMinutes?: Array<{ label: string; onClick: () => void }>;
}

const QUARTER_SLOTS = Array.from({ length: 96 }, (_, idx) => {
  const totalMin = idx * 15;
  return {
    totalMin,
    label: formatMinutesToHHMM(totalMin),
  };
});

/**
 * Bộ chọn ngày & giờ cách điệu cho sự kiện: cho phép gõ trực tiếp từ bàn phím
 * hoặc bấm mở danh sách mốc 0p / 15p / 30p / 45p bằng chuột.
 */
export function EventTimePicker({
  label,
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  quickDurationMinutes,
}: EventTimePickerProps) {
  const [draft, setDraft] = useState(timeValue);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(timeValue);
  }, [timeValue]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocDown);
    return () => window.removeEventListener('mousedown', onDocDown);
  }, [open]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const parsed = parseFlexibleTimeInput(timeValue);
    if (!parsed) return;
    const slotIdx = Math.floor((parsed.hours * 60 + parsed.minutes) / 15);
    const targetTop = Math.max(0, slotIdx * 32 - 64);
    listRef.current.scrollTop = targetTop;
  }, [open, timeValue]);

  const commitDraft = (raw: string) => {
    const parsed = parseFlexibleTimeInput(raw);
    if (!parsed) {
      setDraft(timeValue);
      return;
    }
    const formatted = formatMinutesToHHMM(parsed.hours * 60 + parsed.minutes);
    setDraft(formatted);
    onTimeChange(formatted);
  };

  const activeLabel = useMemo(() => timeValue.slice(0, 5), [timeValue]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--text-muted)]">{label}</span>
        {quickDurationMinutes && quickDurationMinutes.length > 0 && (
          <div className="flex items-center gap-1">
            {quickDurationMinutes.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.onClick}
                className="liquid-pill rounded-full border bg-[var(--surface-muted)]/60 px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border bg-[var(--surface-muted)]/40 px-2.5 py-2 transition focus-within:border-[var(--accent)] focus-within:bg-[var(--surface)]">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <input
            type="date"
            required
            value={dateValue}
            onChange={(e) => onDateChange(e.target.value)}
            className="w-full min-w-0 bg-transparent text-xs font-medium outline-none"
          />
        </label>

        <div ref={containerRef} className="relative w-28 shrink-0">
          <div className="flex items-center gap-1.5 rounded-xl border bg-[var(--surface-muted)]/40 px-2.5 py-2 transition focus-within:border-[var(--accent)] focus-within:bg-[var(--surface)]">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              title="Chọn giờ bằng chuột"
              aria-label="Chọn giờ bằng chuột"
              className="text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              <Clock className="h-3.5 w-3.5 shrink-0" />
            </button>
            <input
              type="text"
              inputMode="numeric"
              value={draft}
              onFocus={() => setOpen(true)}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => commitDraft(draft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDraft(draft);
                  setOpen(false);
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              placeholder="HH:MM"
              className="w-full bg-transparent text-center text-xs font-semibold tabular-nums outline-none"
            />
          </div>

          {open && (
            <div
              ref={listRef}
              className="animate-pop-in liquid-glass-strong absolute right-0 top-11 z-50 max-h-52 w-28 overflow-y-auto rounded-2xl p-1"
            >
              {QUARTER_SLOTS.map((slot) => {
                const isSelected = slot.label === activeLabel;
                return (
                  <button
                    key={slot.label}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setDraft(slot.label);
                      onTimeChange(slot.label);
                      setOpen(false);
                    }}
                    className={cn(
                      'flex h-8 w-full items-center justify-center rounded-xl text-xs tabular-nums transition',
                      isSelected
                        ? 'bg-[var(--accent)] font-semibold text-white'
                        : 'text-[var(--text)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]'
                    )}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
