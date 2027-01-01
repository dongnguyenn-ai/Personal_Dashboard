'use client';

import React, { useState } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import { cn, compressImageToDataUrl, isSafeHttpUrl } from '@/lib/utils';

const GRADIENT_PRESETS: Array<{ name: string; value: string }> = [
  {
    name: 'Rừng sương',
    value: 'linear-gradient(135deg, #d4ebe3 0%, #eaf4f0 50%, #cde2da 100%)',
  },
  {
    name: 'Bình minh',
    value: 'linear-gradient(135deg, #fde8d7 0%, #fff4e6 50%, #f9dce0 100%)',
  },
  {
    name: 'Biển xanh',
    value: 'linear-gradient(135deg, #dbeafe 0%, #e0f2fe 50%, #ccfbf1 100%)',
  },
  {
    name: 'Oải hương',
    value: 'linear-gradient(135deg, #ede9fe 0%, #fae8ff 50%, #e0e7ff 100%)',
  },
  {
    name: 'Hoàng hôn dịu',
    value: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 40%, #fecdd3 100%)',
  },
  {
    name: 'Đêm tĩnh lặng',
    value: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #164e63 100%)',
  },
];

interface PageBackgroundControlProps {
  pathname: string;
  open: boolean;
  onClose: () => void;
}

export function PageBackgroundControl({
  pathname,
  open,
  onClose,
}: PageBackgroundControlProps) {
  const { pageBackgrounds, setPageBackground, pushToast } = useAppData();
  const current = pageBackgrounds[pathname];
  const [urlInput, setUrlInput] = useState(
    current?.kind === 'image' && current.value.startsWith('http') ? current.value : ''
  );
  const [overlayOpacity, setOverlayOpacity] = useState(current?.overlayOpacity ?? 0.65);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1440, 0.72);
      setPageBackground(pathname, {
        kind: 'image',
        value: dataUrl,
        overlayOpacity,
      });
      pushToast('Đã đặt hình nền cho trang này.', 'success');
    } catch {
      pushToast('Không thể đọc tệp ảnh hình nền.', 'error');
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed || !isSafeHttpUrl(trimmed)) {
      pushToast('Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://', 'error');
      return;
    }
    setPageBackground(pathname, {
      kind: 'image',
      value: trimmed,
      overlayOpacity,
    });
    pushToast('Đã cập nhật hình nền từ đường dẫn.', 'success');
  };

  const handleSelectGradient = (value: string) => {
    setPageBackground(pathname, {
      kind: 'gradient',
      value,
      overlayOpacity,
    });
    pushToast('Đã áp dụng nền chuyển sắc cho trang này.', 'success');
  };

  const handleOpacityChange = (val: number) => {
    setOverlayOpacity(val);
    if (current) {
      setPageBackground(pathname, { ...current, overlayOpacity: val });
    }
  };

  const handleClear = () => {
    setPageBackground(pathname, null);
    setUrlInput('');
    pushToast('Đã xóa hình nền trang này.', 'info');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Hình nền cho trang hiện tại"
      subtitle={`Đang áp dụng riêng cho đường dẫn: ${pathname}`}
      size="md"
    >
      <div className="space-y-4">
        {/* Tải ảnh từ thiết bị */}
        <div className="space-y-2">
          <div className="text-xs font-medium">Tải ảnh từ máy (tự nén nhẹ)</div>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed bg-[var(--surface-muted)]/40 px-4 py-4 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]">
            <Upload className="h-4 w-4" />
            <span>Chọn tệp hình ảnh (JPG, PNG, WebP)...</span>
            <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          </label>
        </div>

        {/* Nhập URL ảnh */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium">Hoặc dán đường dẫn ảnh</label>
          <div className="flex gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://images.unsplash.com/..."
              className="flex-1 rounded-lg border bg-transparent px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              onClick={handleApplyUrl}
              className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              Áp dụng
            </button>
          </div>
        </div>

        {/* Mẫu nền chuyển sắc có sẵn */}
        <div className="space-y-2">
          <div className="text-xs font-medium">Mẫu nền dịu mắt có sẵn (không tốn dung lượng)</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {GRADIENT_PRESETS.map((preset) => {
              const active =
                current?.kind === 'gradient' && current.value === preset.value;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleSelectGradient(preset.value)}
                  style={{ background: preset.value }}
                  className={cn(
                    'flex h-16 items-end rounded-xl border p-2 text-left text-[11px] font-semibold transition hover:scale-[1.02]',
                    preset.name === 'Đêm tĩnh lặng' ? 'text-white' : 'text-slate-800',
                    active && 'ring-2 ring-[var(--accent)] ring-offset-2'
                  )}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Độ phủ làm dịu nền */}
        <div className="space-y-1.5 rounded-xl border bg-[var(--surface-muted)]/40 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Độ phủ làm dịu (giữ chữ dễ đọc)</span>
            <span className="tabular-nums text-[var(--text-muted)]">
              {Math.round(overlayOpacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={0.9}
            step={0.05}
            value={overlayOpacity}
            onChange={(e) => handleOpacityChange(Number(e.target.value))}
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <div className="flex items-center justify-between border-t pt-3">
          {current ? (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa hình nền trang này
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <ImageIcon className="h-3.5 w-3.5" /> Chưa đặt hình nền
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            Xong
          </button>
        </div>
      </div>
    </Modal>
  );
}
