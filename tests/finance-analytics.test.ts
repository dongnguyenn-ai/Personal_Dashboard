import { describe, expect, it } from 'vitest';
import {
  computeDailyExpenseSeries,
  computeExpenseCategoryBreakdown,
  computeMonthlyFinanceSummaries,
} from '@/lib/domain/finance-analytics';
import type { Transaction, TransactionCategory } from '@/types/database';

const CATS: TransactionCategory[] = [
  { id: 'food', slug: 'food', name: 'Ăn uống', type: 'expense', color: '#f59e0b' },
  { id: 'study', slug: 'study', name: 'Học tập', type: 'expense', color: '#3b82f6' },
];

const TXS: Transaction[] = [
  {
    id: '1',
    type: 'income',
    title: 'Trợ cấp',
    amount: 4000000,
    occurred_on: '2027-01-01',
    category_id: null,
    note: '',
    created_at: '',
    updated_at: '',
  },
  {
    id: '2',
    type: 'expense',
    title: 'Cơm trưa',
    amount: 45000,
    occurred_on: '2027-01-05',
    category_id: 'food',
    note: '',
    created_at: '',
    updated_at: '',
  },
  {
    id: '3',
    type: 'expense',
    title: 'Sách',
    amount: 120000,
    occurred_on: '2027-01-05',
    category_id: 'study',
    note: '',
    created_at: '',
    updated_at: '',
  },
];

describe('Phân tích Thu Chi kiểu Student Budget Tracker', () => {
  it('tổng hợp chính xác 12 tháng trong năm', () => {
    const months = computeMonthlyFinanceSummaries(TXS, 2027);
    expect(months).toHaveLength(12);
    expect(months[0].totalIncome).toBe(4000000);
    expect(months[0].totalExpense).toBe(165000);
    expect(months[0].netBalance).toBe(3835000);
    expect(months[1].totalExpense).toBe(0);
  });

  it('lọc đúng phân loại chi trên biểu đồ ngày và biểu đồ tròn', () => {
    const allDaily = computeDailyExpenseSeries(TXS, '2027-01', null);
    expect(allDaily[4].amount).toBe(165000);

    const foodOnly = computeDailyExpenseSeries(TXS, '2027-01', new Set(['food']));
    expect(foodOnly[4].amount).toBe(45000);

    const pie = computeExpenseCategoryBreakdown(TXS, '2027-01', CATS, null);
    expect(pie[0].name).toBe('Học tập');
    expect(pie[1].name).toBe('Ăn uống');
    expect(pie[0].value + pie[1].value).toBe(165000);
  });
});
