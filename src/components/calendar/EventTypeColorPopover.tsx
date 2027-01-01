'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ClipboardPaste, RotateCcw } from 'lucide-react';
import { GOOGLE_EVENT_COLORS } from '@/lib/icons';
import { cn, normalizeHexColor } from '@/lib/utils';

interface EventTypeColorPopoverProps {
  label: string;
  value: string;
  hasOverride?: boolean;
  size?: 'sm' | 'md';
  onChange: (hex: string) => void;
  onReset?: () => void;
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const POPOVER_WIDTH = 244;
const POPOVER_ESTIMATED_HEIGHT = 240;

export function EventTypeColorPopover({
  label,
  value,
  hasOverride = false,
  size = 'md',
  onChange,
  onReset,
  onNotify,
}: EventTypeColorPopoverProps) {
  const safeHex = normalizeHexColor(value) ?? '#6366F1';
  const [open, setOpen] = useState(false);
  const [hexDraft, setHexDraft] = useState(safeHex);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setHexDraft(safeHex);
  }, [safeHex]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const margin = 10;
    let left = rect.right - POPOVER_WIDTH;
    if (left < margin) left = rect.left;
    if (left + POPOVER_WIDTH > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - POPOVER_WIDTH - margin);
    }
    let top = rect.bottom + 8;
    if (top + POPOVER_ESTIMATED_HEIGHT > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - POPOVER_ESTIMATED_HEIGHT - 8);
    }
    setCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onReposition = () => updatePosition();
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (open) {
      // Focus & select ô HEX để người dùng nhấn Ctrl+V ngay sau khi mở bảng màu
      const frame = window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [open]);

  const isDraftValid = normalizeHexColor(hexDraft) !== null;

  const handleDraftChange = (raw: string) => {
    setHexDraft(raw);
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      onChange(normalized);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const normalized = normalizeHexColor(pasted);
    if (normalized) {
      e.preventDefault();
      setHexDraft(normalized);
      onChange(normalized);
    }
  };

  const handleClipboardButton = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        onNotify?.('Trình duyệt không hỗ trợ đọc tự động. Hãy nhấn Ctrl+V vào ô mã màu.', 'info');
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      const text = await navigator.clipboard.readText();
      const normalized = normalizeHexColor(text);
      if (normalized) {
        setHexDraft(normalized);
        onChange(normalized);
        onNotify?.(`Đã dán màu ${normalized}`, 'success');
      } else {
        onNotify?.('Bộ nhớ tạm không chứa mã màu hex hợp lệ (ví dụ #3D8B74).', 'error');
        inputRef.current?.focus();
      }
    } catch {
      onNotify?.('Không truy cập được bộ nhớ tạm. Hãy nhấn Ctrl+V vào ô mã màu.', 'info');
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  };

  return (
    <div
      data-no-drag="true"
      draggable={false}
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="relative shrink-0"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={`Đổi màu "${label}" (${safeHex})`}
        aria-label={`Đổi màu ${label}`}
        aria-expanded={open}
        style={{ backgroundColor: safeHex }}
        className={cn(
          'block rounded-full border border-black/15 shadow-sm transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] dark:border-white/25',
          size === 'sm' ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5',
          open && 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]'
        )}
      />

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-no-drag="true"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: POPOVER_WIDTH,
              zIndex: 80,
            }}
            className="liquid-glass-strong animate-scale-in space-y-2.5 rounded-2xl p-3 text-xs text-[var(--text)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-semibold">{label}</span>
              {hasOverride && onReset && (
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setOpen(false);
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
                  title="Khôi phục màu mặc định"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Mặc định
                </button>
              )}
            </div>

            {/* Ô nhập / dán trực tiếp mã HEX */}
            <div className="flex items-center gap-1.5">
              <span
                style={{ backgroundColor: isDraftValid ? normalizeHexColor(hexDraft)! : safeHex }}
                className="h-7 w-7 shrink-0 rounded-lg border border-black/10 shadow-inner dark:border-white/20"
              />
              <input
                ref={inputRef}
                type="text"
                value={hexDraft}
                onChange={(e) => handleDraftChange(e.target.value)}
                onPaste={handlePaste}
                onBlur={() => {
                  if (!isDraftValid) setHexDraft(safeHex);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const normalized = normalizeHexColor(hexDraft);
                    if (normalized) {
                      onChange(normalized);
                      setOpen(false);
                    }
                  }
                }}
                placeholder="#3D8B74"
                aria-label="Nhập hoặc dán mã màu hex"
                spellCheck={false}
                autoComplete="off"
                maxLength={9}
                className={cn(
                  'h-7 min-w-0 flex-1 rounded-lg border bg-[var(--surface)] px-2 font-mono text-[11px] uppercase outline-none transition focus:ring-2 focus:ring-[var(--accent)]/40',
                  !isDraftValid && 'border-red-400 focus:ring-red-400/40'
                )}
              />
              <button
                type="button"
                onClick={handleClipboardButton}
                title="Dán mã màu từ bộ nhớ tạm"
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border bg-[var(--surface)] px-2 text-[11px] font-medium transition hover:bg-[var(--surface-muted)]"
              >
                <ClipboardPaste className="h-3 w-3" />
                Dán
              </button>
            </div>

            {/* 11 màu nhanh Google Calendar */}
            <div className="grid grid-cols-6 gap-1.5">
              {GOOGLE_EVENT_COLORS.map((swatch) => {
                const active = safeHex === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => {
                      const normalized = swatch.hex.toUpperCase();
                      setHexDraft(normalized);
                      onChange(normalized);
                    }}
                    title={swatch.name}
                    aria-label={swatch.name}
                    style={{ backgroundColor: swatch.hex }}
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full border border-black/10 transition hover:scale-110 dark:border-white/20',
                      active && 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]'
                    )}
                  >
                    {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                  </button>
                );
              })}
            </div>

            {/* Bảng chọn màu trực quan của hệ điều hành */}
            <label className="flex cursor-pointer items-center justify-between rounded-xl border bg-[var(--surface)]/70 px-2.5 py-1.5 text-[11px] text-[var(--text-muted)] transition hover:bg-[var(--surface-muted)] hover:text-[var(--text)]">
              <span>Chọn từ bảng màu</span>
              <input
                type="color"
                value={safeHex}
                onChange={(e) => {
                  const normalized = normalizeHexColor(e.target.value);
                  if (normalized) {
                    setHexDraft(normalized);
                    onChange(normalized);
                  }
                }}
                className="h-5 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </label>
          </div>,
          document.body
        )}
    </div>
  );
}
