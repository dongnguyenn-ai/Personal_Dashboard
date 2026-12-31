import { describe, expect, it } from 'vitest';
import {
  computeEventExpenseSync,
  getDefaultCategorySlugForEvent,
} from '@/lib/domain/finance-sync';
import type { Transaction, TransactionCategory } from '@/types/database';

const CATEGORIES: TransactionCategory[] = [
  { id: 'c-food', slug: 'food', name: 'Ăn uống', type: 'expense', color: '#f59e0b' },
  { id: 'c-sport', slug: 'sport', name: 'Thể thao', type: 'expense', color: '#10b981' },
  { id: 'c-study', slug: 'study', name: 'Học tập & Cà phê', type: 'expense', color: '#3b82f6' },
  { id: 'c-other', slug: 'other_expense', name: 'Chi khác', type: 'expense', color: '#64748b' },
];

describe('Đồng bộ hai chiều sự kiện Lịch <-> Sổ chi tiêu', () => {
  it('ánh xạ đúng danh mục mặc định cho từng loại sự kiện', () => {
    expect(getDefaultCategorySlugForEvent('event', 'meal')).toBe('food');
    expect(getDefaultCategorySlugForEvent('water')).toBe('food');
    expect(getDefaultCategorySlugForEvent('event', 'workout')).toBe('sport');
    expect(getDefaultCategorySlugForEvent('event', 'self_study')).toBe('study');
  });

  it('tạo giao dịch chi mới khi thêm sự kiện có giá tiền', () => {
    const action = computeEventExpenseSync(
      undefined,
      {
        sourceKind: 'event',
        sourceId: 'ev-1',
        eventType: 'meal',
        title: 'Bún bò Huế',
        occurredOn: '2026-12-30',
        amount: 45000,
      },
      CATEGORIES
    );
    expect(action.kind).toBe('create');
    if (action.kind === 'create') {
      expect(action.payload.amount).toBe(45000);
      expect(action.payload.category_id).toBe('c-food');
      expect(action.payload.linked_event_id).toBe('ev-1');
    }
  });

  it('cập nhật giao dịch hiện có khi sửa giá tiền hoặc ngày', () => {
    const existing: Transaction = {
      id: 'tx-1',
      type: 'expense',
      title: 'Bún bò Huế',
      amount: 45000,
      occurred_on: '2026-12-30',
      category_id: 'c-food',
      note: '',
      linked_event_id: 'ev-1',
      linked_water_log_id: null,
      created_at: '',
      updated_at: '',
    };
    const action = computeEventExpenseSync(
      existing,
      {
        sourceKind: 'event',
        sourceId: 'ev-1',
        eventType: 'meal',
        title: 'Bún bò đặc biệt',
        occurredOn: '2026-12-30',
        amount: 60000,
      },
      CATEGORIES
    );
    expect(action.kind).toBe('update');
    if (action.kind === 'update') {
      expect(action.patch.amount).toBe(60000);
      expect(action.patch.title).toBe('Bún bò đặc biệt');
    }
  });

  it('xóa giao dịch liên kết khi người dùng đặt giá tiền về 0', () => {
    const existing: Transaction = {
      id: 'tx-1',
      type: 'expense',
      title: 'Tiền sân',
      amount: 30000,
      occurred_on: '2026-12-30',
      category_id: 'c-sport',
      note: '',
      linked_event_id: 'ev-2',
      linked_water_log_id: null,
      created_at: '',
      updated_at: '',
    };
    const action = computeEventExpenseSync(
      existing,
      {
        sourceKind: 'event',
        sourceId: 'ev-2',
        eventType: 'workout',
        title: 'Chạy bộ',
        occurredOn: '2026-12-30',
        amount: 0,
      },
      CATEGORIES
    );
    expect(action).toEqual({ kind: 'delete', transactionId: 'tx-1' });
  });
});
