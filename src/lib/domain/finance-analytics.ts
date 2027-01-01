import type { Transaction, TransactionCategory } from '@/types/database';

export interface MonthlyFinanceSummary {
  monthKey: string; // YYYY-MM
  monthNumber: number; // 1..12
  label: string; // Tháng 1..Tháng 12
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  incomeCount: number;
  expenseCount: number;
}

/**
 * Tổng hợp cơ sở dữ liệu Tháng (12 dòng tương ứng 12 tháng của năm được chọn).
 */
export function computeMonthlyFinanceSummaries(
  transactions: Transaction[],
  year: number
): MonthlyFinanceSummary[] {
  const summaries: MonthlyFinanceSummary[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    return {
      monthKey: `${year}-${String(m).padStart(2, '0')}`,
      monthNumber: m,
      label: `Tháng ${m}`,
      totalIncome: 0,
      totalExpense: 0,
      netBalance: 0,
      incomeCount: 0,
      expenseCount: 0,
    };
  });

  const prefix = `${year}-`;
  for (const tx of transactions) {
    if (!tx.occurred_on.startsWith(prefix)) continue;
    const monthIdx = Number(tx.occurred_on.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    const bucket = summaries[monthIdx];
    if (tx.type === 'income') {
      bucket.totalIncome += tx.amount;
      bucket.incomeCount += 1;
    } else {
      bucket.totalExpense += tx.amount;
      bucket.expenseCount += 1;
    }
    bucket.netBalance = bucket.totalIncome - bucket.totalExpense;
  }

  return summaries;
}

export interface DailyExpensePoint {
  day: string;
  dateStr: string;
  amount: number;
}

/**
 * Tính tổng chi theo từng ngày trong tháng, có hỗ trợ lọc theo tập danh mục chi.
 */
export function computeDailyExpenseSeries(
  transactions: Transaction[],
  monthKey: string,
  includedCategoryIds: Set<string> | null
): DailyExpensePoint[] {
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const map = new Map<string, number>();

  for (let d = 1; d <= daysInMonth; d += 1) {
    map.set(`${monthKey}-${String(d).padStart(2, '0')}`, 0);
  }

  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.occurred_on.startsWith(monthKey)) continue;
    const catKey = tx.category_id ?? 'uncat';
    if (includedCategoryIds !== null && !includedCategoryIds.has(catKey)) continue;
    if (map.has(tx.occurred_on)) {
      map.set(tx.occurred_on, (map.get(tx.occurred_on) ?? 0) + tx.amount);
    }
  }

  return Array.from(map.entries()).map(([dateStr, amount]) => ({
    day: dateStr.slice(8, 10),
    dateStr,
    amount,
  }));
}

export interface ExpenseSlice {
  categoryId: string;
  name: string;
  value: number;
  color: string;
  percent: number;
}

/**
 * Tính cơ cấu chi tiêu theo danh mục trong tháng để vẽ biểu đồ tròn.
 */
export function computeExpenseCategoryBreakdown(
  transactions: Transaction[],
  monthKey: string,
  categories: TransactionCategory[],
  includedCategoryIds: Set<string> | null = null
): ExpenseSlice[] {
  const grouped = new Map<string, number>();
  let total = 0;

  for (const tx of transactions) {
    if (tx.type !== 'expense' || !tx.occurred_on.startsWith(monthKey)) continue;
    const catKey = tx.category_id ?? 'uncat';
    if (includedCategoryIds !== null && !includedCategoryIds.has(catKey)) continue;
    grouped.set(catKey, (grouped.get(catKey) ?? 0) + tx.amount);
    total += tx.amount;
  }

  return Array.from(grouped.entries())
    .map(([categoryId, value]) => {
      const cat = categories.find((c) => c.id === categoryId);
      return {
        categoryId,
        name: cat?.name ?? 'Chưa phân loại',
        value,
        color: cat?.color ?? '#94a3b8',
        percent: total > 0 ? Math.round((value / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.value - a.value);
}
