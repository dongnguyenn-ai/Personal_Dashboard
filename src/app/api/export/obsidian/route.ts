import { NextResponse } from 'next/server';
import { z } from 'zod';
import { buildObsidianDailyMarkdown } from '@/lib/domain/obsidian-markdown';

const PayloadSchema = z.object({
  dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  events: z.array(z.any()),
  waterLogs: z.array(z.any()),
  transactions: z.array(z.any()),
  tasks: z.array(z.any()),
  pomodoroSessions: z.array(z.any()),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const parsed = PayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu trường ngày hoặc dữ liệu xuất Obsidian.' }, { status: 400 });
  }

  const markdown = buildObsidianDailyMarkdown(parsed.data as Parameters<typeof buildObsidianDailyMarkdown>[0]);
  return new NextResponse(markdown, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${parsed.data.dateStr}.md"`,
    },
  });
}
