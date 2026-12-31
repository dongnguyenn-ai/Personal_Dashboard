import type { EventType, Transaction, TransactionCategory } from '@/types/database';

export interface EventExpenseSyncInput {
  sourceKind: 'event' | 'water';
  sourceId: string;
  eventType?: EventType;
  title: string;
  occurredOn: string; // YYYY-MM-DD
  amount: number;
  note?: string;
}

export type ExpenseSyncAction =
  | { kind: 'noop' }
  | { kind: 'delete'; transactionId: string }
  | {
      kind: 'create';
      payload: Omit<Transaction, 'id' | 'created_at' | 'updated_at'>;
    }
  | {
      kind: 'update';
      transactionId: string;
      patch: Partial<Pick<Transaction, 'title' | 'amount' | 'occurred_on' | 'category_id' | 'note'>>;
    };

/**
 * Ánh xạ loại sự kiện trên Lịch hoặc mục Nước uống sang mã danh mục chi tiêu mặc định.
 */
export function getDefaultCategorySlugForEvent(
  sourceKind: 'event' | 'water',
  eventType?: EventType
): string {
  if (sourceKind === 'water' || eventType === 'meal') return 'food';
  if (eventType === 'workout') return 'sport';
  if (eventType === 'self_study' || eventType === 'fixed_schedule') return 'study';
  return 'other_expense';
}

/**
 * Tìm mã định danh danh mục chi tiêu phù hợp nhất dựa trên loại sự kiện.
 */
export function resolveCategoryIdForEvent(
  categories: TransactionCategory[],
  sourceKind: 'event' | 'water',
  eventType?: EventType
): string | null {
  const slug = getDefaultCategorySlugForEvent(sourceKind, eventType);
  const expenseCategories = categories.filter((c) => c.type === 'expense');
  const exact = expenseCategories.find((c) => c.slug === slug);
  if (exact) return exact.id;
  const fallback = expenseCategories.find((c) => c.slug === 'other_expense');
  return fallback?.id ?? expenseCategories[0]?.id ?? null;
}

/**
 * Tính toán hành động đồng bộ hai chiều khi người dùng tạo, sửa hoặc xóa giá tiền
 * trên sự kiện Lịch hoặc mục Nước uống.
 */
export function computeEventExpenseSync(
  existingTx: Transaction | undefined,
  input: EventExpenseSyncInput,
  categories: TransactionCategory[]
): ExpenseSyncAction {
  const cleanAmount = Math.max(0, Math.round(Number(input.amount) || 0));

  if (cleanAmount === 0) {
    if (existingTx) {
      return { kind: 'delete', transactionId: existingTx.id };
    }
    return { kind: 'noop' };
  }

  const categoryId = resolveCategoryIdForEvent(categories, input.sourceKind, input.eventType);
  const defaultTitle =
    input.sourceKind === 'water'
      ? `Đồ uống: ${input.title}`
      : input.title.trim() || 'Chi tiêu từ Lịch';

  if (existingTx) {
    const unchanged =
      existingTx.amount === cleanAmount &&
      existingTx.occurred_on === input.occurredOn &&
      existingTx.title === defaultTitle;
    if (unchanged) {
      return { kind: 'noop' };
    }
    return {
      kind: 'update',
      transactionId: existingTx.id,
      patch: {
        title: defaultTitle,
        amount: cleanAmount,
        occurred_on: input.occurredOn,
        category_id: existingTx.category_id ?? categoryId,
        note: input.note ?? existingTx.note,
      },
    };
  }

  return {
    kind: 'create',
    payload: {
      type: 'expense',
      title: defaultTitle,
      amount: cleanAmount,
      occurred_on: input.occurredOn,
      category_id: categoryId,
      note: input.note ?? 'Tự động đồng bộ từ Lịch',
      linked_event_id: input.sourceKind === 'event' ? input.sourceId : null,
      linked_water_log_id: input.sourceKind === 'water' ? input.sourceId : null,
    },
  };
}
