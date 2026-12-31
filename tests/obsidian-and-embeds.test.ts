import { describe, expect, it } from 'vitest';
import { buildObsidianDailyMarkdown } from '@/lib/domain/obsidian-markdown';
import { parseMeditationEmbedUrl } from '@/lib/domain/media-embeds';

describe('Xuất Markdown Obsidian & Phân tích đường dẫn nhạc thiền', () => {
  it('tạo đúng YAML frontmatter và nội dung nhật ký ngày cho Obsidian', () => {
    const md = buildObsidianDailyMarkdown({
      dateStr: '2026-12-30',
      events: [
        {
          id: 'e1',
          title: 'Ăn trưa',
          event_type: 'meal',
          start_at: new Date(2026, 11, 30, 12, 0).toISOString(),
          end_at: new Date(2026, 11, 30, 12, 30).toISOString(),
          journal_note: 'Ngon và no',
          cost_amount: 45000,
          meal: {
            meal_slot: 'lunch',
            dish_name: 'Cơm gà',
            calories_kcal: 600,
            carbs_g: 70,
            protein_g: 30,
            fat_g: 20,
            sugar_g: 5,
            ai_estimated: false,
            user_reviewed: true,
          },
          created_at: '',
          updated_at: '',
        },
      ],
      waterLogs: [
        {
          id: 'w1',
          log_date: '2026-12-30',
          drink_type: 'Nước lọc',
          volume_ml: 500,
          calories_kcal: 0,
          sugar_g: 0,
          cost_amount: 0,
          note: '',
          is_ai_estimated: false,
          created_at: '',
        },
      ],
      transactions: [
        {
          id: 't1',
          type: 'expense',
          title: 'Ăn trưa',
          amount: 45000,
          occurred_on: '2026-12-30',
          category_id: null,
          note: '',
          created_at: '',
          updated_at: '',
        },
      ],
      tasks: [],
      pomodoroSessions: [],
    });

    expect(md).toContain('date: 2026-12-30');
    expect(md).toContain('water_ml: 500');
    expect(md).toContain('calories_kcal: 600');
    expect(md).toContain('expense_vnd: 45000');
    expect(md).toContain('Ngon và no');
  });

  it('chuyển đổi chính xác link YouTube, YouTube Music và Spotify sang iframe nhúng', () => {
    expect(parseMeditationEmbedUrl('https://music.youtube.com/watch?v=1ZYbU82GVz4')).toEqual({
      platform: 'youtube',
      embedUrl: 'https://www.youtube-nocookie.com/embed/1ZYbU82GVz4?rel=0',
    });
    expect(parseMeditationEmbedUrl('https://youtu.be/jfKfPfyJRdk')).toEqual({
      platform: 'youtube',
      embedUrl: 'https://www.youtube-nocookie.com/embed/jfKfPfyJRdk?rel=0',
    });
    expect(parseMeditationEmbedUrl('https://open.spotify.com/playlist/37i9dQZF1DWZqd5JICZI0u')).toEqual({
      platform: 'spotify',
      embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZqd5JICZI0u?utm_source=generator',
    });
  });
});
