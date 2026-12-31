'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  DRINK_PRESETS,
  DRINK_VOLUMES_ML,
  calculateDrinkNutrition,
} from '@/lib/domain/nutrition-presets';
import { formatLocalDateStr } from '@/lib/utils';

interface WaterModalProps {
  open: boolean;
  onClose: () => void;
  defaultDate?: string;
}

export function WaterModal({ open, onClose, defaultDate }: WaterModalProps) {
  const { addWaterLog, pushToast } = useAppData();
  const [logDate, setLogDate] = useState(defaultDate || formatLocalDateStr());
  const [drinkType, setDrinkType] = useState('Nước lọc');
  const [customDrink, setCustomDrink] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [volumeMl, setVolumeMl] = useState(500);
  const [calories, setCalories] = useState(0);
  const [sugar, setSugar] = useState(0);
  const [costAmount, setCostAmount] = useState(0);
  const [note, setNote] = useState('');
  const [isAiEstimated, setIsAiEstimated] = useState(false);
  const [loadingAi, setLoadingAi] = useState(false);

  useEffect(() => {
    if (open) {
      setLogDate(defaultDate || formatLocalDateStr());
      setDrinkType('Nước lọc');
      setCustomDrink('');
      setUseCustom(false);
      setVolumeMl(500);
      setCalories(0);
      setSugar(0);
      setCostAmount(0);
      setNote('');
      setIsAiEstimated(false);
    }
  }, [open, defaultDate]);

  // Tính tức thì theo bảng định mức cho đồ uống phổ biến
  useEffect(() => {
    if (!useCustom) {
      const result = calculateDrinkNutrition(drinkType, volumeMl);
      setCalories(result.calories_kcal);
      setSugar(result.sugar_g);
      setIsAiEstimated(false);
    }
  }, [drinkType, volumeMl, useCustom]);

  const handleEstimateWithAi = async () => {
    const targetName = customDrink.trim();
    if (!targetName) {
      pushToast('Hãy nhập tên đồ uống trước khi gọi trí tuệ nhân tạo.', 'error');
      return;
    }
    setLoadingAi(true);
    try {
      const res = await fetch('/api/ai/analyze-drink', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drinkName: targetName, volumeMl }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast(data.error || 'Không thể ước tính đồ uống lúc này.', 'error');
        return;
      }
      setCalories(Number(data.calories_kcal) || 0);
      setSugar(Number(data.sugar_g) || 0);
      setIsAiEstimated(true);
      if (data.note) setNote(data.note);
      pushToast('Đã điền gợi ý dinh dưỡng từ Gemini AI. Bạn có thể sửa lại trước khi lưu.', 'success');
    } catch {
      pushToast('Lỗi kết nối khi gọi Gemini AI.', 'error');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = useCustom ? customDrink.trim() : drinkType;
    if (!finalName) {
      pushToast('Vui lòng chọn hoặc nhập loại đồ uống.', 'error');
      return;
    }
    addWaterLog({
      log_date: logDate,
      drink_type: finalName,
      volume_ml: Math.max(50, Math.min(5000, Number(volumeMl) || 250)),
      calories_kcal: Math.max(0, Number(calories) || 0),
      sugar_g: Math.max(0, Number(sugar) || 0),
      cost_amount: Math.max(0, Math.round(Number(costAmount) || 0)),
      note: note.trim(),
      is_ai_estimated: isAiEstimated,
    });
    pushToast(
      `Đã ghi ${volumeMl} ml ${finalName}${costAmount > 0 ? ' và đồng bộ sang Sổ chi tiêu' : ''}.`,
      'success'
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Ghi lượng nước & đồ uống"
      subtitle="Không chiếm khung giờ trên lưới lịch — tổng hợp gọn ở đầu cột mỗi ngày"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">Ngày uống</label>
            <input
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Giá tiền (đ, tùy chọn)</label>
            <input
              type="number"
              min={0}
              step={1000}
              value={costAmount || ''}
              onChange={(e) => setCostAmount(Number(e.target.value) || 0)}
              placeholder="0 — tự đồng bộ sang Sổ chi tiêu"
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-medium">Loại đồ uống</label>
            <button
              type="button"
              onClick={() => setUseCustom((v) => !v)}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {useCustom ? 'Chọn từ danh sách sẵn' : '+ Nhập đồ uống lạ (dùng AI)'}
            </button>
          </div>
          {useCustom ? (
            <div className="flex gap-2">
              <input
                type="text"
                value={customDrink}
                onChange={(e) => setCustomDrink(e.target.value)}
                placeholder="Ví dụ: Trà sữa ô long ít đường, nước ép ổi..."
                className="flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={handleEstimateWithAi}
                disabled={loadingAi}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2f6f5e] px-3 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {loadingAi ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Tính AI
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {DRINK_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => setDrinkType(preset.name)}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    drinkType === preset.name
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-medium text-[var(--accent)]'
                      : 'hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium">Dung tích (ml)</label>
          <div className="flex flex-wrap items-center gap-2">
            {DRINK_VOLUMES_ML.map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => setVolumeMl(ml)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  volumeMl === ml
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'hover:bg-[var(--surface-muted)]'
                }`}
              >
                {ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`}
              </button>
            ))}
            <input
              type="number"
              min={50}
              max={3000}
              step={50}
              value={volumeMl}
              onChange={(e) => setVolumeMl(Number(e.target.value) || 0)}
              className="w-24 rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border bg-[var(--surface-muted)]/60 p-3">
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
              Năng lượng ước tính (kcal)
            </label>
            <input
              type="number"
              min={0}
              step={0.1}
              value={calories}
              onChange={(e) => setCalories(Number(e.target.value) || 0)}
              className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-sm font-medium outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
              Lượng đường ước tính (g)
            </label>
            <input
              type="number"
              min={0}
              step={0.1}
              value={sugar}
              onChange={(e) => setSugar(Number(e.target.value) || 0)}
              className="w-full rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-sm font-medium outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium">Ghi chú thêm</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: Uống sau buổi chạy bộ..."
            className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
          >
            Lưu lượng nước
          </button>
        </div>
      </form>
    </Modal>
  );
}
