'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface LeafLogoProps {
  className?: string;
}

/**
 * Biểu tượng chiếc lá đang rơi cho thương hiệu LEAF - Work & Life & Passion.
 */
export function LeafLogo({ className }: LeafLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('h-6 w-6', className)}
      aria-hidden="true"
    >
      {/* Đường gió lướt khi lá rơi */}
      <path
        d="M9 11C13 13 14 17 11 20C8 23 10 28 15 30"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="2 3"
        opacity="0.55"
      />
      {/* Chiếc lá đang nghiêng rơi */}
      <g className="animate-leaf-fall origin-center">
        <path
          d="M29.5 10.5C21.5 10.5 15 15.8 14.2 24.4C14 25.9 15.2 27.1 16.7 26.9C25.3 26.1 30.6 19.6 30.6 11.6C30.6 11 30.1 10.5 29.5 10.5Z"
          fill="currentColor"
          fillOpacity="0.92"
        />
        <path
          d="M12.5 28.6C16.2 24.8 21.8 19.3 28.4 12.8"
          stroke="white"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.88"
        />
        <path
          d="M20.5 20.6C21 18.2 20.6 16.3 19.4 14.9"
          stroke="white"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M22.2 18.9C24.5 18.4 26.2 18.7 27.4 19.8"
          stroke="white"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.65"
        />
      </g>
    </svg>
  );
}
