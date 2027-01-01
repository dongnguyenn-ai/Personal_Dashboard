'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LiquidAddButtonProps {
  onClick: () => void;
  ariaLabel: string;
  size?: 'md' | 'lg';
  active?: boolean;
  className?: string;
}

/**
 * Nút dấu cộng (+) phong cách Liquid Glass gọn đẹp, dùng thống nhất trên các trang.
 */
export function LiquidAddButton({
  onClick,
  ariaLabel,
  size = 'md',
  active = false,
  className,
}: LiquidAddButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={cn(
        'liquid-fab group inline-flex shrink-0 items-center justify-center rounded-2xl',
        size === 'lg' ? 'h-13 w-13' : 'h-11 w-11',
        className
      )}
    >
      <Plus
        className={cn(
          'transition-transform duration-300 group-hover:rotate-90',
          size === 'lg' ? 'h-7 w-7 stroke-[2.5]' : 'h-6 w-6 stroke-[2.5]',
          active && 'rotate-45 group-hover:rotate-45'
        )}
      />
    </button>
  );
}
