'use client';

import React, { useMemo, useState } from 'react';
import { addDays, startOfWeek } from 'date-fns';
import { cn, formatLocalDateStr } from '@/lib/utils';

export interface HeatmapCellStyle {
  colorClass?: string;
  bgHex?: string;
  tooltip: string;
}

export interface HeatmapLegendItem {
  label: string;
  colorClass?: string;
  bgHex?: string;
}

interface YearHeatmapProps {
  year: number;
  getCellStyle: (dateStr: string) => HeatmapCellStyle;
  onCellClick?: (dateStr: string) => void;
  legendItems?: HeatmapLegendItem[];
  legendLeftLabel?: string;
  legendRightLabel?: string;
}

const MONTH_LABELS = [
  'Th1',
  'Th2',
  'Th3',
  'Th4',
  'Th5',
  'Th6',
  'Th7',
  'Th8',
  'Th9',
  'Th10',
  'Th11',
  'Th12',
];

const WEEKDAY_LABELS = ['T2', '', 'T4', '', 'T6', '', ''];

/**
 * Bản đồ nhiệt 1 năm (kiểu biểu đồ đóng góp GitHub) có thể tái sử dụng cho Giấc ngủ & Thói quen.
 */
export function YearHeatmap({
  year,
  getCellStyle,
  onCellClick,
  legendItems,
  legendLeftLabel,
  legendRightLabel,
}: YearHeatmapProps) {
  const [hovered, setHovered] = useState<{ dateStr: string; tooltip: string } | null>(null);

  const { weeks, monthPositions } = useMemo(() => {
    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const gridStart = startOfWeek(jan1, { weekStartsOn: 1 });

    const allWeeks: Array<Array<{ dateStr: string; inYear: boolean; date: Date }>> = [];
    const positions: Array<{ weekIdx: number; label: string }> = [];
    let lastMonth = -1;
    let cursor = gridStart;

    while (cursor <= dec31 || allWeeks.length === 0) {
      const week: Array<{ dateStr: string; inYear: boolean; date: Date }> = [];
      for (let d = 0; d < 7; d += 1) {
        const dt = addDays(cursor, d);
        const inYear = dt.getFullYear() === year;
        if (inYear && dt.getMonth() !== lastMonth && dt.getDate() <= 7) {
          lastMonth = dt.getMonth();
          positions.push({ weekIdx: allWeeks.length, label: MONTH_LABELS[lastMonth] });
        }
        week.push({
          dateStr: formatLocalDateStr(dt),
          inYear,
          date: dt,
        });
      }
      allWeeks.push(week);
      cursor = addDays(cursor, 7);
    }

    return { weeks: allWeeks, monthPositions: positions };
  }, [year]);

  const monthByWeek = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of monthPositions) map.set(p.weekIdx, p.label);
    return map;
  }, [monthPositions]);

  return (
    <div className="space-y-2.5">
      <div className="overflow-x-auto pb-1">
        <div className="inline-block min-w-full">
          {/* Hàng nhãn tháng */}
          <div className="mb-1 flex pl-7">
            {weeks.map((_, wIdx) => (
              <div
                key={wIdx}
                className="mr-[3px] w-3 shrink-0 overflow-visible whitespace-nowrap text-[10px] text-[var(--text-muted)]"
              >
                {monthByWeek.get(wIdx) ?? ''}
              </div>
            ))}
          </div>

          <div className="flex">
            {/* Cột nhãn thứ trong tuần */}
            <div className="mr-1.5 flex w-5 shrink-0 flex-col gap-[3px]">
              {WEEKDAY_LABELS.map((lbl, idx) => (
                <div
                  key={idx}
                  className="flex h-3 items-center justify-end text-[9px] text-[var(--text-muted)]"
                >
                  {lbl}
                </div>
              ))}
            </div>

            {/* Lưới 53 tuần × 7 ngày */}
            <div className="flex">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="mr-[3px] flex flex-col gap-[3px]">
                  {week.map((day) => {
                    if (!day.inYear) {
                      return <div key={day.dateStr} className="h-3 w-3 rounded-[2px] opacity-0" />;
                    }
                    const style = getCellStyle(day.dateStr);
                    return (
                      <button
                        key={day.dateStr}
                        type="button"
                        onClick={() => onCellClick?.(day.dateStr)}
                        onMouseEnter={() => setHovered({ dateStr: day.dateStr, tooltip: style.tooltip })}
                        onMouseLeave={() => setHovered(null)}
                        onFocus={() => setHovered({ dateStr: day.dateStr, tooltip: style.tooltip })}
                        onBlur={() => setHovered(null)}
                        title={style.tooltip}
                        aria-label={style.tooltip}
                        style={style.bgHex ? { backgroundColor: style.bgHex } : undefined}
                        className={cn(
                          'h-3 w-3 rounded-[2px] border border-black/5 transition-transform hover:z-10 hover:scale-125 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] dark:border-white/10',
                          !style.bgHex && (style.colorClass ?? 'bg-[var(--surface-muted)]'),
                          onCellClick && 'cursor-pointer'
                        )}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Thanh thông tin khi rê chuột & chú thích */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <div className="min-h-[16px]">
          {hovered ? (
            <span className="font-medium text-[var(--text)]">{hovered.tooltip}</span>
          ) : (
            <span>Rê chuột hoặc bấm vào một ô ngày để xem chi tiết</span>
          )}
        </div>

        {legendItems && legendItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {legendLeftLabel && <span>{legendLeftLabel}</span>}
            {legendItems.map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-1">
                <span
                  style={item.bgHex ? { backgroundColor: item.bgHex } : undefined}
                  className={cn(
                    'inline-block h-2.5 w-2.5 rounded-[2px] border border-black/10 dark:border-white/10',
                    !item.bgHex && item.colorClass
                  )}
                />
                {item.label && <span>{item.label}</span>}
              </span>
            ))}
            {legendRightLabel && <span>{legendRightLabel}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
