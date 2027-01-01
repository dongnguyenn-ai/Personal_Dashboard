'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  LayoutGrid,
  Link2,
  List,
  Pencil,
  Plus,
  Tag,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  computeDailyExpenseSeries,
  computeExpenseCategoryBreakdown,
  computeMonthlyFinanceSummaries,
} from '@/lib/domain/finance-analytics';
import type { Transaction, TransactionType } from '@/types/database';
import { cn, formatCurrencyVND, formatLocalDateStr } from '@/lib/utils';

export default function FinancePage() {
  const {
    transactions,
    transactionCategories,
    saveTransaction,
    deleteTransaction,
    addTransactionCategory,
    deleteTransactionCategory,
    pushToast,
  } = useAppData();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [monthsViewMode, setMonthsViewMode] = useState<'grid' | 'table'>('grid');

  // Bộ lọc danh mục chi trên biểu đồ cột theo ngày (null = hiện tất cả)
  const [includedCatIds, setIncludedCatIds] = useState<Set<string> | null>(null);

  // Modal sửa giao dịch & quản lý danh mục
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [occurredOn, setOccurredOn] = useState(formatLocalDateStr());
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [newCatColor, setNewCatColor] = useState('#f59e0b');

  // Biểu mẫu thêm nhanh riêng cho Thu (trái) và Chi (phải)
  const defaultDateForSelectedMonth = useMemo(() => {
    const todayStr = formatLocalDateStr();
    return todayStr.startsWith(selectedMonth) ? todayStr : `${selectedMonth}-01`;
  }, [selectedMonth]);

  const expenseCategories = useMemo(
    () => transactionCategories.filter((c) => c.type === 'expense'),
    [transactionCategories]
  );
  const incomeCategories = useMemo(
    () => transactionCategories.filter((c) => c.type === 'income'),
    [transactionCategories]
  );

  const [incTitle, setIncTitle] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incDate, setIncDate] = useState(defaultDateForSelectedMonth);
  const [incCatId, setIncCatId] = useState('');

  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(defaultDateForSelectedMonth);
  const [expCatId, setExpCatId] = useState('');

  useEffect(() => {
    setIncDate(defaultDateForSelectedMonth);
    setExpDate(defaultDateForSelectedMonth);
  }, [defaultDateForSelectedMonth]);

  // Đồng bộ năm khi đổi năm trên đầu trang
  const handleYearChange = (nextYear: number) => {
    setSelectedYear(nextYear);
    const monthPart = selectedMonth.slice(5, 7);
    setSelectedMonth(`${nextYear}-${monthPart}`);
  };

  // Database Tháng (12 dòng / 12 ô)
  const availableYears = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const yearSet = new Set<number>([baseYear - 1, baseYear, baseYear + 1]);
    for (const tx of transactions) {
      const y = Number(tx.occurred_on.slice(0, 4));
      if (Number.isInteger(y) && y >= 2000 && y <= 2100) {
        yearSet.add(y);
      }
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [transactions]);

  const monthlySummaries = useMemo(
    () => computeMonthlyFinanceSummaries(transactions, selectedYear),
    [transactions, selectedYear]
  );

  // Giao dịch của tháng đang chọn, tách 2 database riêng: Thu & Chi
  const incomeList = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === 'income' && tx.occurred_on.startsWith(selectedMonth))
        .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
    [transactions, selectedMonth]
  );

  const expenseList = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === 'expense' && tx.occurred_on.startsWith(selectedMonth))
        .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
    [transactions, selectedMonth]
  );

  const selectedSummary = useMemo(() => {
    const found = monthlySummaries.find((s) => s.monthKey === selectedMonth);
    return (
      found ?? {
        monthKey: selectedMonth,
        monthNumber: Number(selectedMonth.slice(5, 7)),
        label: `Tháng ${Number(selectedMonth.slice(5, 7))}`,
        totalIncome: 0,
        totalExpense: 0,
        netBalance: 0,
        incomeCount: 0,
        expenseCount: 0,
      }
    );
  }, [monthlySummaries, selectedMonth]);

  // Biểu đồ cột Chi từng ngày trong tháng (có lọc phân loại)
  const dailyExpenseData = useMemo(
    () => computeDailyExpenseSeries(transactions, selectedMonth, includedCatIds),
    [transactions, selectedMonth, includedCatIds]
  );

  // Biểu đồ tròn Chi trong tháng này
  const pieData = useMemo(
    () =>
      computeExpenseCategoryBreakdown(
        transactions,
        selectedMonth,
        transactionCategories,
        includedCatIds
      ),
    [transactions, selectedMonth, transactionCategories, includedCatIds]
  );

  const allFilterKeys = useMemo(
    () => [...expenseCategories.map((c) => c.id), 'uncat'],
    [expenseCategories]
  );

  const toggleExpenseFilter = (catKey: string) => {
    setIncludedCatIds((prev) => {
      const base = prev === null ? new Set(allFilterKeys) : new Set(prev);
      if (base.has(catKey)) base.delete(catKey);
      else base.add(catKey);
      return base.size === allFilterKeys.length ? null : base;
    });
  };

  const isCatIncluded = (catKey: string) =>
    includedCatIds === null || includedCatIds.has(catKey);

  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setTxType(tx.type);
    setTitle(tx.title);
    setAmount(tx.amount);
    setOccurredOn(tx.occurred_on);
    setCategoryId(tx.category_id ?? '');
    setNote(tx.note);
    setModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || amount <= 0) {
      pushToast('Hãy nhập tên khoản mục và số tiền lớn hơn 0.', 'error');
      return;
    }
    saveTransaction({
      id: editingTx?.id,
      type: txType,
      title: title.trim(),
      amount: Math.round(amount),
      occurred_on: occurredOn,
      category_id: categoryId || null,
      note: note.trim(),
      linked_event_id: editingTx?.linked_event_id ?? null,
      linked_water_log_id: editingTx?.linked_water_log_id ?? null,
    });
    pushToast(
      editingTx
        ? 'Đã cập nhật giao dịch (tự đồng bộ ngược về Lịch nếu có liên kết).'
        : 'Đã ghi nhận giao dịch mới.',
      'success'
    );
    setModalOpen(false);
  };

  const handleQuickAdd = (type: TransactionType, e: React.FormEvent) => {
    e.preventDefault();
    const isInc = type === 'income';
    const rawTitle = (isInc ? incTitle : expTitle).trim();
    const rawAmount = Number(isInc ? incAmount : expAmount) || 0;
    const rawDate = isInc ? incDate : expDate;
    const rawCat = (isInc ? incCatId : expCatId) || (isInc ? incomeCategories[0]?.id : expenseCategories[0]?.id) || null;

    if (!rawTitle || rawAmount <= 0) {
      pushToast('Hãy nhập nội dung và số tiền lớn hơn 0.', 'error');
      return;
    }

    saveTransaction({
      type,
      title: rawTitle,
      amount: Math.round(rawAmount),
      occurred_on: rawDate || defaultDateForSelectedMonth,
      category_id: rawCat,
      note: '',
      linked_event_id: null,
      linked_water_log_id: null,
    });

    if (isInc) {
      setIncTitle('');
      setIncAmount('');
    } else {
      setExpTitle('');
      setExpAmount('');
    }
    pushToast(isInc ? 'Đã thêm khoản thu.' : 'Đã thêm khoản chi.', 'success');
  };

  const handleAddCat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_');
    addTransactionCategory({
      name: newCatName.trim(),
      slug,
      type: newCatType,
      color: newCatColor,
    });
    setNewCatName('');
    pushToast('Đã thêm danh mục thu chi mới.', 'success');
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
      {/* Đầu trang */}
      <div className="animate-fade-up flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Thu Chi</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => handleYearChange(Number(e.target.value))}
            aria-label="Chọn năm"
            className="rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <div className="flex rounded-xl border bg-[var(--surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMonthsViewMode('grid')}
              title="Dạng lưới"
              aria-label="Dạng lưới"
              className={cn(
                'liquid-pill inline-flex items-center justify-center rounded-lg p-1.5',
                monthsViewMode === 'grid'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-muted)]'
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthsViewMode('table')}
              title="Dạng bảng"
              aria-label="Dạng bảng"
              className={cn(
                'liquid-pill inline-flex items-center justify-center rounded-lg p-1.5',
                monthsViewMode === 'table'
                  ? 'bg-[var(--accent)] text-white'
                  : 'text-[var(--text-muted)]'
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            title="Danh mục"
            className="liquid-pill inline-flex items-center gap-1 rounded-xl border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            <Tag className="h-3.5 w-3.5" /> Danh mục
          </button>
        </div>
      </div>

      {/* PHẦN 1: Database Tháng — mỗi tháng là 1 ô (hoặc 1 dòng trong bảng) */}
      <section className="animate-fade-up space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--text)]">
            Tổng hợp Thu Chi — {selectedYear}
          </span>
          <span className="text-[var(--text-muted)]">
            <strong className="text-[var(--accent)]">{selectedSummary.label}</strong>
          </span>
        </div>

        {monthsViewMode === 'grid' ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {monthlySummaries.map((m) => {
              const active = m.monthKey === selectedMonth;
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedMonth(m.monthKey)}
                  className={cn(
                    'rounded-2xl border bg-[var(--surface)] p-3 text-left transition hover:-translate-y-0.5 hover:shadow-sm',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 ring-1 ring-[var(--accent)]/40'
                      : 'hover:border-[var(--accent)]/50'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{m.label}</span>
                    {active && (
                      <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                    )}
                  </div>
                  <div className="mt-2 space-y-1 text-[11px] tabular-nums">
                    <div className="flex justify-between gap-1 text-emerald-700 dark:text-emerald-300">
                      <span>Thu</span>
                      <span className="font-medium">
                        {m.totalIncome > 0 ? `+${Math.round(m.totalIncome / 1000)}k` : '0'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-1 text-rose-600 dark:text-rose-300">
                      <span>Chi</span>
                      <span className="font-medium">
                        {m.totalExpense > 0 ? `-${Math.round(m.totalExpense / 1000)}k` : '0'}
                      </span>
                    </div>
                    <div
                      className={cn(
                        'flex justify-between gap-1 border-t pt-1 font-semibold',
                        m.netBalance >= 0 ? 'text-[var(--text)]' : 'text-rose-600'
                      )}
                    >
                      <span>Dư</span>
                      <span>
                        {m.netBalance === 0
                          ? '0'
                          : `${m.netBalance > 0 ? '+' : ''}${Math.round(m.netBalance / 1000)}k`}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-[var(--surface)]">
            <table className="w-full min-w-[600px] text-xs">
              <thead>
                <tr className="border-b bg-[var(--surface-muted)]/60 text-[var(--text-muted)]">
                  <th className="px-4 py-2.5 text-left font-medium">Tháng</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số khoản Thu</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tổng Thu</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số khoản Chi</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tổng Chi</th>
                  <th className="px-4 py-2.5 text-right font-medium">Số dư tháng</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {monthlySummaries.map((m) => {
                  const active = m.monthKey === selectedMonth;
                  return (
                    <tr
                      key={m.monthKey}
                      onClick={() => setSelectedMonth(m.monthKey)}
                      className={cn(
                        'cursor-pointer transition hover:bg-[var(--surface-muted)]/40',
                        active && 'bg-[var(--accent-soft)]/50 font-semibold'
                      )}
                    >
                      <td className="px-4 py-2.5">{m.label}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {m.incomeCount}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCurrencyVND(m.totalIncome)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                        {m.expenseCount}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-rose-600 dark:text-rose-300">
                        {formatCurrencyVND(m.totalExpense)}
                      </td>
                      <td
                        className={cn(
                          'px-4 py-2.5 text-right tabular-nums',
                          m.netBalance >= 0 ? 'text-[var(--text)]' : 'text-rose-600'
                        )}
                      >
                        {formatCurrencyVND(m.netBalance)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* PHẦN 2: Biểu đồ cột Chi theo từng ngày (có 2 đường nét đứt 50k xanh & 100k đỏ + bộ lọc) + Ô nhỏ biểu đồ tròn bên phải */}
      <section className="animate-fade-up grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="mb-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">
                  Chi tiêu từng ngày — {selectedSummary.label}/{selectedYear}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Đường nét đứt: <span className="font-medium text-emerald-600">50.000đ (Tốt)</span> ·{' '}
                  <span className="font-medium text-rose-600">100.000đ (Vượt mức)</span>
                </p>
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => setIncludedCatIds(null)}
                  className="rounded-md border px-2 py-0.5 hover:bg-[var(--surface-muted)]"
                >
                  Chọn hết
                </button>
                <button
                  type="button"
                  onClick={() => setIncludedCatIds(new Set())}
                  className="rounded-md border px-2 py-0.5 hover:bg-[var(--surface-muted)]"
                >
                  Bỏ hết
                </button>
              </div>
            </div>

            {/* Bộ lọc phân loại chi muốn hiển thị */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Filter className="h-3 w-3" /> Lọc chi:
              </span>
              {expenseCategories.map((cat) => {
                const active = isCatIncluded(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleExpenseFilter(cat.id)}
                    style={
                      active
                        ? { borderColor: cat.color, backgroundColor: `${cat.color}1f` }
                        : undefined
                    }
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] transition',
                      active
                        ? 'font-medium text-[var(--text)]'
                        : 'text-[var(--text-muted)] opacity-55 line-through'
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-72 w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải biểu đồ...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyExpenseData} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                  <XAxis dataKey="day" fontSize={10} />
                  <YAxis
                    fontSize={10}
                    tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    domain={[0, (dataMax: number) => Math.max(120000, Math.ceil(dataMax / 20000) * 20000)]}
                  />
                  <Tooltip
                    formatter={(value: number) => [formatCurrencyVND(value), 'Tổng chi']}
                    labelFormatter={(lbl) => `Ngày ${lbl}/${selectedMonth.slice(5, 7)}`}
                  />
                  <ReferenceLine
                    y={50000}
                    stroke="#16a34a"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: '50k · Tốt',
                      position: 'insideTopRight',
                      fill: '#16a34a',
                      fontSize: 10,
                    }}
                  />
                  <ReferenceLine
                    y={100000}
                    stroke="#dc2626"
                    strokeDasharray="5 5"
                    strokeWidth={1.5}
                    label={{
                      value: '100k · Vượt mức',
                      position: 'insideTopRight',
                      fill: '#dc2626',
                      fontSize: 10,
                    }}
                  />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                    {dailyExpenseData.map((d) => {
                      const fill =
                        d.amount > 100000
                          ? '#dc2626'
                          : d.amount > 50000
                            ? '#f59e0b'
                            : '#16a34a';
                      return <Cell key={d.dateStr} fill={d.amount === 0 ? '#cbd5e1' : fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Ô nhỏ bên phải: Biểu đồ tròn Chi trong tháng này */}
        <div className="flex flex-col rounded-2xl border bg-[var(--surface)] p-4">
          <h2 className="text-sm font-semibold">Cơ cấu Chi tháng này</h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            {formatCurrencyVND(pieData.reduce((s, x) => s + x.value, 0))} (theo bộ lọc)
          </p>

          <div className="mt-2 h-48 w-full">
            {!mounted ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Đang tải...
              </div>
            ) : pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Chưa có khoản chi khớp bộ lọc.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={72}
                    paddingAngle={2}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.categoryId} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatCurrencyVND(value)} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-2 space-y-1.5 overflow-y-auto text-[11px]">
            {pieData.map((slice) => (
              <div key={slice.categoryId} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate">{slice.name}</span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {slice.percent}% · {Math.round(slice.value / 1000)}k
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PHẦN 3: Hai database riêng Trái (Thu) / Phải (Chi) */}
      <section className="animate-fade-up grid gap-4 lg:grid-cols-2">
        {/* CỘT TRÁI: Database THU */}
        <div className="overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs">
          <div className="flex items-center justify-between border-b bg-emerald-50/70 px-4 py-3 dark:bg-emerald-950/25">
            <div className="flex items-center gap-2">
              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Thu nhập (Income)
              </h2>
            </div>
            <span className="text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              +{formatCurrencyVND(selectedSummary.totalIncome)}
            </span>
          </div>

          {/* Thêm nhanh khoản Thu */}
          <form
            onSubmit={(e) => handleQuickAdd('income', e)}
            className="grid grid-cols-1 gap-2 border-b bg-[var(--surface-muted)]/35 p-3 sm:grid-cols-[1fr_110px_130px_auto]"
          >
            <input
              type="text"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              placeholder="Nguồn thu mới..."
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
            />
            <input
              type="number"
              min={1000}
              step={1000}
              value={incAmount}
              onChange={(e) => setIncAmount(e.target.value)}
              placeholder="Số tiền"
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
            />
            <input
              type="date"
              value={incDate}
              onChange={(e) => setIncDate(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2 py-1.5 text-xs outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              title="Thêm khoản thu"
            >
              <Plus className="h-4 w-4" />
            </button>
            <select
              value={incCatId}
              onChange={(e) => setIncCatId(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2 py-1 text-[11px] outline-none sm:col-span-4"
            >
              {incomeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  Phân loại: {c.name}
                </option>
              ))}
            </select>
          </form>

          <div className="divide-y">
            {incomeList.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có khoản thu nào trong {selectedSummary.label}.
              </div>
            ) : (
              incomeList.map((tx) => {
                const cat = transactionCategories.find((c) => c.id === tx.category_id);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[var(--surface-muted)]/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{tx.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>{tx.occurred_on}</span>
                        {cat && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                        +{formatCurrencyVND(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEdit(tx)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                        aria-label="Sửa"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteTransaction(tx.id);
                          pushToast('Đã xóa khoản thu.', 'info');
                        }}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                        aria-label="Xóa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CỘT PHẢI: Database CHI */}
        <div className="overflow-hidden rounded-2xl border bg-[var(--surface)] shadow-xs">
          <div className="flex items-center justify-between border-b bg-rose-50/70 px-4 py-3 dark:bg-rose-950/25">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-rose-600" />
              <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Chi tiêu (Expenses)
              </h2>
            </div>
            <span className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-300">
              -{formatCurrencyVND(selectedSummary.totalExpense)}
            </span>
          </div>

          {/* Thêm nhanh khoản Chi */}
          <form
            onSubmit={(e) => handleQuickAdd('expense', e)}
            className="grid grid-cols-1 gap-2 border-b bg-[var(--surface-muted)]/35 p-3 sm:grid-cols-[1fr_110px_130px_auto]"
          >
            <input
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="Khoản chi mới..."
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="number"
              min={1000}
              step={1000}
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              placeholder="Số tiền"
              className="rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none focus:border-rose-500"
            />
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2 py-1.5 text-xs outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
              title="Thêm khoản chi"
            >
              <Plus className="h-4 w-4" />
            </button>
            <select
              value={expCatId}
              onChange={(e) => setExpCatId(e.target.value)}
              className="rounded-lg border bg-[var(--surface)] px-2 py-1 text-[11px] outline-none sm:col-span-4"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  Phân loại: {c.name}
                </option>
              ))}
            </select>
          </form>

          <div className="divide-y">
            {expenseList.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có khoản chi nào trong {selectedSummary.label}.
              </div>
            ) : (
              expenseList.map((tx) => {
                const cat = transactionCategories.find((c) => c.id === tx.category_id);
                const isLinked = Boolean(tx.linked_event_id || tx.linked_water_log_id);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[var(--surface-muted)]/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{tx.title}</span>
                        {isLinked && (
                          <span
                            title="Đồng bộ hai chiều với Lịch / Nước uống"
                            className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]"
                          >
                            <Link2 className="h-2.5 w-2.5" /> Lịch
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>{tx.occurred_on}</span>
                        {cat && (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold tabular-nums text-rose-600 dark:text-rose-300">
                        -{formatCurrencyVND(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEdit(tx)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
                        aria-label="Sửa"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteTransaction(tx.id);
                          pushToast('Đã xóa khoản chi.', 'info');
                        }}
                        className="rounded p-1 text-[var(--text-muted)] hover:text-rose-600"
                        aria-label="Xóa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* Hộp thoại chỉnh sửa giao dịch */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTx ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch mới'}
        size="sm"
      >
        <form onSubmit={handleSaveModal} className="space-y-3.5">
          <div className="grid grid-cols-2 rounded-lg bg-[var(--surface-muted)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setTxType('expense')}
              className={cn(
                'rounded-md py-1.5 font-medium',
                txType === 'expense' && 'bg-[var(--surface)] text-rose-600 shadow-xs'
              )}
            >
              Khoản Chi
            </button>
            <button
              type="button"
              onClick={() => setTxType('income')}
              className={cn(
                'rounded-md py-1.5 font-medium',
                txType === 'income' && 'bg-[var(--surface)] text-emerald-700 shadow-xs'
              )}
            >
              Khoản Thu
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Nội dung</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Số tiền (đ)</label>
              <input
                type="number"
                required
                min={1000}
                step={1000}
                value={amount || ''}
                onChange={(e) => setAmount(Number(e.target.value) || 0)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày</label>
              <input
                type="date"
                required
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Danh mục</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-lg border bg-[var(--surface)] px-3 py-2 text-sm outline-none"
            >
              <option value="">-- Chưa phân loại --</option>
              {transactionCategories
                .filter((c) => c.type === txType)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border px-4 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              Lưu
            </button>
          </div>
        </form>
      </Modal>

      {/* Hộp thoại quản lý danh mục Thu/Chi */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Quản lý danh mục Thu / Chi"
        size="sm"
      >
        <div className="space-y-4">
          <div className="max-h-60 space-y-1 overflow-y-auto">
            {transactionCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{cat.name}</span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    ({cat.type === 'income' ? 'Thu' : 'Chi'})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteTransactionCategory(cat.id)}
                  className="text-[var(--text-muted)] hover:text-rose-600"
                  title="Xóa danh mục"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddCat} className="space-y-2 border-t pt-3">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Tên danh mục mới..."
              className="w-full rounded-lg border bg-transparent px-3 py-1.5 text-xs outline-none"
            />
            <div className="flex items-center gap-2">
              <select
                value={newCatType}
                onChange={(e) => setNewCatType(e.target.value as TransactionType)}
                className="flex-1 rounded-lg border bg-[var(--surface)] px-2.5 py-1.5 text-xs outline-none"
              >
                <option value="expense">Chi</option>
                <option value="income">Thu</option>
              </select>
              <input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-7 w-10 cursor-pointer rounded border"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--accent)] py-2 text-xs font-medium text-white hover:opacity-90"
            >
              + Thêm danh mục
            </button>
          </form>
        </div>
      </Modal>
    </div>
  );
}
