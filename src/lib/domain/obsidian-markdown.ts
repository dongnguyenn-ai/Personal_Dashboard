import type { CalendarEvent, PomodoroSession, Task, Transaction, WaterLog } from '@/types/database';
import { SLEEP_QUALITY_META } from '@/lib/domain/sleep-classifier';

export interface ObsidianDailySnapshot {
  dateStr: string; // YYYY-MM-DD
  events: CalendarEvent[];
  waterLogs: WaterLog[];
  transactions: Transaction[];
  tasks: Task[];
  pomodoroSessions: PomodoroSession[];
}

const EVENT_TYPE_LABEL: Record<string, string> = {
  meditation: 'Tập thiền',
  workout: 'Tập thể dục',
  meal: 'Bữa ăn',
  fixed_schedule: 'Lịch cố định',
  self_study: 'Thời gian tự học',
  sleep: 'Giấc ngủ',
  entertainment: 'Giải trí',
  personal: 'Cá nhân',
  work: 'Công việc',
  social: 'Gặp gỡ',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getLocalDateStr(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Tạo nội dung tệp Markdown chuẩn Nhật ký hằng ngày (Daily Note) cho Obsidian,
 * gồm phần thuộc tính YAML đầu trang và toàn bộ dòng thời gian, việc hoàn thành, chi tiêu.
 */
export function buildObsidianDailyMarkdown(snapshot: ObsidianDailySnapshot): string {
  const { dateStr } = snapshot;

  const dayEvents = snapshot.events
    .filter((ev) => {
      if (ev.event_type === 'sleep' && ev.sleep?.wake_date) {
        return ev.sleep.wake_date === dateStr;
      }
      return getLocalDateStr(ev.start_at) === dateStr;
    })
    .sort((a, b) => a.start_at.localeCompare(b.start_at));

  const dayWater = snapshot.waterLogs.filter((w) => w.log_date === dateStr);
  const totalWaterMl = dayWater.reduce((sum, w) => sum + w.volume_ml, 0);
  const drinkCalories = dayWater.reduce((sum, w) => sum + w.calories_kcal, 0);

  const mealCalories = dayEvents
    .filter((e) => e.event_type === 'meal' && e.meal)
    .reduce((sum, e) => sum + (e.meal?.calories_kcal ?? 0), 0);

  const totalCalories = Math.round(mealCalories + drinkCalories);

  const dayTx = snapshot.transactions.filter((tx) => tx.occurred_on === dateStr);
  const totalExpense = dayTx
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const totalIncome = dayTx
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const dayPomodoro = snapshot.pomodoroSessions.filter(
    (p) => getLocalDateStr(p.started_at) === dateStr
  );
  const focusMinutes = dayPomodoro.reduce((sum, p) => sum + p.focus_minutes, 0);

  const sleepEv = dayEvents.find((e) => e.event_type === 'sleep');
  const sleepLabel = sleepEv?.sleep
    ? SLEEP_QUALITY_META[sleepEv.sleep.quality_label].label
    : 'Chưa ghi nhận';

  const dayTasksDone = snapshot.tasks.filter(
    (t) => t.status === 'done' && t.completed_at && getLocalDateStr(t.completed_at) === dateStr
  );

  const lines: string[] = [
    '---',
    `date: ${dateStr}`,
    `water_ml: ${totalWaterMl}`,
    `calories_kcal: ${totalCalories}`,
    `expense_vnd: ${totalExpense}`,
    `income_vnd: ${totalIncome}`,
    `focus_minutes: ${focusMinutes}`,
    `pomodoro_sessions: ${dayPomodoro.length}`,
    `sleep_quality: "${sleepLabel}"`,
    'tags:',
    '  - daily-note',
    '  - personal-dashboard',
    '---',
    '',
    `# Nhật ký ngày ${dateStr}`,
    '',
    '## Tổng quan nhanh',
    `- **Nước uống:** ${totalWaterMl.toLocaleString('vi-VN')} ml`,
    `- **Năng lượng nạp vào:** ${totalCalories.toLocaleString('vi-VN')} kcal`,
    `- **Giấc ngủ:** ${sleepLabel}`,
    `- **Tập trung Pomodoro:** ${dayPomodoro.length} phiên (${focusMinutes} phút)`,
    `- **Chi tiêu:** ${totalExpense.toLocaleString('vi-VN')} đ | **Thu nhập:** ${totalIncome.toLocaleString('vi-VN')} đ`,
    '',
    '## Dòng thời gian trong ngày',
  ];

  if (dayEvents.length === 0) {
    lines.push('_Chưa có sự kiện nào được ghi nhận._');
  } else {
    for (const ev of dayEvents) {
      const costSuffix = ev.cost_amount > 0 ? ` — ${ev.cost_amount.toLocaleString('vi-VN')} đ` : '';
      lines.push(
        `- **${formatTime(ev.start_at)}–${formatTime(ev.end_at)}** [${EVENT_TYPE_LABEL[ev.event_type]}] ${ev.title}${costSuffix}`
      );
      if (ev.meal) {
        lines.push(
          `  - Dinh dưỡng: ${ev.meal.calories_kcal} kcal | Tinh bột: ${ev.meal.carbs_g}g | Đạm: ${ev.meal.protein_g}g | Chất béo: ${ev.meal.fat_g}g | Đường: ${ev.meal.sugar_g}g`
        );
      }
      if (ev.workout) {
        lines.push(
          `  - Buổi tập: ${ev.workout.sport_name} | ${ev.workout.calories_burned} kcal tiêu thụ${ev.workout.external_url ? ` | [Chi tiết](${ev.workout.external_url})` : ''}`
        );
      }
      if (ev.journal_note.trim()) {
        lines.push(`  - Nhật ký: ${ev.journal_note.trim()}`);
      }
    }
  }

  lines.push('', '## Việc đã hoàn thành');
  if (dayTasksDone.length === 0) {
    lines.push('- _Chưa có việc nào hoàn thành trong ngày này._');
  } else {
    for (const task of dayTasksDone) {
      lines.push(`- [x] ${task.title}`);
    }
  }

  lines.push('', '## Chi tiết đồ uống');
  if (dayWater.length === 0) {
    lines.push('- _Chưa ghi nhận đồ uống._');
  } else {
    for (const w of dayWater) {
      lines.push(
        `- ${w.drink_type}: ${w.volume_ml} ml (${w.calories_kcal} kcal, ${w.sugar_g}g đường)${
          w.cost_amount > 0 ? ` — ${w.cost_amount.toLocaleString('vi-VN')} đ` : ''
        }`
      );
    }
  }

  lines.push('');
  return lines.join('\n');
}
