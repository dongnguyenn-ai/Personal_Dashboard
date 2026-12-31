'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Link2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useAppData } from '@/components/providers/AppDataProvider';
import type { Transaction, TransactionType } from '@/types/database';
import { cn, formatCurrencyVND, formatLocalDateStr } from '@/lib/utils';

type ChartTab = 'pie' | 'daily' | 'monthly';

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
  const [selectedMonth, setSelectedMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [activeTab, setActiveTab] = useState<'all' | 'expense' | 'income'>('all');
  const [chartTab, setChartTab] = useState<ChartTab>('pie');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [occurredOn, setOccurredOn] = useState(formatLocalDateStr());
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [newCatColor, setNewCatColor] = useState('#f59e0b');

  const monthTransactions = useMemo(
    () =>
      transactions
        .filter((tx) => tx.occurred_on.startsWith(selectedMonth))
        .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
    [transactions, selectedMonth]
  );

  const visibleTransactions = useMemo(
    () =>
      activeTab === 'all'
        ? monthTransactions
        : monthTransactions.filter((tx) => tx.type === activeTab),
    [monthTransactions, activeTab]
  );

  const totalIncome = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'income')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );
  const totalExpense = useMemo(
    () =>
      monthTransactions
        .filter((tx) => tx.type === 'expense')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [monthTransactions]
  );
  const balance = totalIncome - totalExpense;

  // Dữ liệu biểu đồ tròn (cơ cấu chi tiêu theo danh mục)
  const pieData = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const tx of monthTransactions) {
      if (tx.type !== 'expense') continue;
      const key = tx.category_id ?? 'uncat';
      grouped.set(key, (grouped.get(key) ?? 0) + tx.amount);
    }
    return Array.from(grouped.entries()).map(([catId, value]) => {
      const cat = transactionCategories.find((c) => c.id === catId);
      return {
        name: cat?.name ?? 'Chưa phân loại',
        value,
        color: cat?.color ?? '#94a3b8',
      };
    });
  }, [monthTransactions, transactionCategories]);

  // Dữ liệu biểu đồ cột theo ngày trong tháng
  const dailyData = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const map = new Map<string, { income: number; expense: number }>();
    for (let d = 1; d <= daysInMonth; d += 1) {
      const key = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      map.set(key, { income: 0, expense: 0 });
    }
    for (const tx of monthTransactions) {
      const cur = map.get(tx.occurred_on);
      if (!cur) continue;
      if (tx.type === 'income') cur.income += tx.amount;
      else cur.expense += tx.amount;
    }
    return Array.from(map.entries()).map(([dateStr, val]) => ({
      day: dateStr.slice(8),
      Thu: val.income,
      Chi: val.expense,
    }));
  }, [monthTransactions, selectedMonth]);

  // Dữ liệu so sánh 6 tháng gần nhất
  const monthlyData = useMemo(() => {
    const [y, m] = selectedMonth.split('-').map(Number);
    const list: Array<{ month: string; Thu: number; Chi: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(y, m - 1 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const income = transactions
        .filter((tx) => tx.type === 'income' && tx.occurred_on.startsWith(key))
        .reduce((sum, tx) => sum + tx.amount, 0);
      const expense = transactions
        .filter((tx) => tx.type === 'expense' && tx.occurred_on.startsWith(key))
        .reduce((sum, tx) => sum + tx.amount, 0);
      list.push({
        month: `${d.getMonth() + 1}/${d.getFullYear()}`,
        Thu: income,
        Chi: expense,
      });
    }
    return list;
  }, [transactions, selectedMonth]);

  const openCreate = (type: TransactionType) => {
    setEditingTx(null);
    setTxType(type);
    setTitle('');
    setAmount(0);
    setOccurredOn(formatLocalDateStr());
    const firstCat = transactionCategories.find((c) => c.type === type);
    setCategoryId(firstCat?.id ?? '');
    setNote('');
    setModalOpen(true);
  };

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

  const handleSave = (e: React.FormEvent) => {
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
        ? 'Đã cập nhật khoản thu chi (tự đồng bộ ngược về Lịch nếu có liên kết).'
        : 'Đã ghi nhận giao dịch mới.',
      'success'
    );
    setModalOpen(false);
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
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
      {/* Tiêu đề & chọn tháng */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Quản lý chi tiêu cá nhân</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Tự động đồng bộ hai chiều với mọi khoản tiền ghi trên sự kiện Lịch & mục Nước uống
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium outline-none"
          />
          <button
            type="button"
            onClick={() => openCreate('income')}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Thu
          </button>
          <button
            type="button"
            onClick={() => openCreate('expense')}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" /> Thêm Chi
          </button>
        </div>
      </div>

      {/* 3 thẻ tổng quan */}
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" /> Tổng Thu tháng này
          </div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
            {formatCurrencyVND(totalIncome)}
          </div>
        </div>
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <ArrowUpRight className="h-3.5 w-3.5 text-rose-600" /> Tổng Chi tháng này
          </div>
          <div className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-300">
            {formatCurrencyVND(totalExpense)}
          </div>
        </div>
        <div className="rounded-2xl border bg-[var(--surface)] p-4">
          <div className="text-xs text-[var(--text-muted)]">Số dư ròng</div>
          <div
            className={cn(
              'mt-1 text-2xl font-semibold',
              balance >= 0 ? 'text-[var(--text)]' : 'text-rose-600'
            )}
          >
            {formatCurrencyVND(balance)}
          </div>
        </div>
      </div>

      {/* Khu vực Biểu đồ */}
      <div className="mb-5 rounded-2xl border bg-[var(--surface)] p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Biểu đồ trực quan</h2>
          <div className="flex rounded-lg border bg-[var(--surface-muted)]/60 p-0.5 text-xs">
            {([
              { id: 'pie', label: 'Biểu đồ tròn' },
              { id: 'daily', label: 'Cột theo ngày' },
              { id: 'monthly', label: 'So sánh tháng' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setChartTab(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1 font-medium transition',
                  chartTab === tab.id
                    ? 'bg-[var(--surface)] text-[var(--text)] shadow-xs'
                    : 'text-[var(--text-muted)]'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {!mounted ? (
            <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
              Đang tải biểu đồ...
            </div>
          ) : chartTab === 'pie' ? (
            pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                Chưa có khoản chi nào trong tháng {selectedMonth}.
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
                    outerRadius={95}
                    label={({ name, percent }) => `${name} (${Math.round((percent || 0) * 100)}%)`}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatCurrencyVND(value)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )
          ) : chartTab === 'daily' ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(value: number) => formatCurrencyVND(value)} />
                <Legend />
                <Bar dataKey="Thu" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Chi" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(value: number) => formatCurrencyVND(value)} />
                <Legend />
                <Bar dataKey="Thu" fill="#2f6f5e" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Chi" fill="#d97736" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Bảng giao dịch & Danh mục */}
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="rounded-2xl border bg-[var(--surface)]">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex gap-1 text-xs">
              {([
                { id: 'all', label: 'Tất cả' },
                { id: 'expense', label: 'Chi' },
                { id: 'income', label: 'Thu' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={cn(
                    'rounded-lg px-3 py-1 font-medium',
                    activeTab === t.id
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-muted)]'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              {visibleTransactions.length} giao dịch
            </span>
          </div>

          <div className="divide-y">
            {visibleTransactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Chưa có giao dịch nào trong mục này.
              </div>
            ) : (
              visibleTransactions.map((tx) => {
                const cat = transactionCategories.find((c) => c.id === tx.category_id);
                const isLinked = Boolean(tx.linked_event_id || tx.linked_water_log_id);
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-xs hover:bg-[var(--surface-muted)]/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium">{tx.title}</span>
                        {isLinked && (
                          <span
                            title="Đồng bộ hai chiều với Lịch / Nước uống"
                            className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] text-[var(--accent)]"
                          >
                            <Link2 className="h-2.5 w-2.5" /> Liên kết Lịch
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
                        {tx.note && <span className="truncate">· {tx.note}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'text-sm font-semibold tabular-nums',
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-300'
                        )}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatCurrencyVND(tx.amount)}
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
                          pushToast('Đã xóa giao dịch.', 'info');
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

        {/* Quản lý danh mục thu chi */}
        <aside className="h-fit space-y-3 rounded-2xl border bg-[var(--surface)] p-4">
          <h3 className="text-xs font-semibold">Danh mục Thu / Chi</h3>
          <div className="space-y-1">
            {transactionCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-[var(--surface-muted)]"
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
                  <Trash2 className="h-3 w-3" />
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
              className="w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-xs outline-none"
            />
            <div className="flex items-center gap-2">
              <select
                value={newCatType}
                onChange={(e) => setNewCatType(e.target.value as TransactionType)}
                className="flex-1 rounded-lg border bg-[var(--surface)] px-2 py-1.5 text-xs outline-none"
              >
                <option value="expense">Chi</option>
                <option value="income">Thu</option>
              </select>
              <input
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[var(--surface-muted)] py-1.5 text-xs font-medium hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
            >
              + Thêm danh mục
            </button>
          </form>
        </aside>
      </div>

      {/* Hộp thoại thêm / sửa giao dịch */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTx ? 'Chỉnh sửa giao dịch' : 'Thêm giao dịch mới'}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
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
              placeholder="Ví dụ: Tiền ăn trưa, lương dạy thêm..."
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
    </div>
  );
}
