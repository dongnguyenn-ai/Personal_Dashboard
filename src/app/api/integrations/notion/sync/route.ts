import { NextResponse } from 'next/server';
import { z } from 'zod';

const NotionSyncSchema = z.object({
  title: z.string().min(1),
  dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  summary: z.string(),
});

export async function POST(request: Request) {
  const apiKey = process.env.NOTION_API_KEY?.trim();
  const databaseId = process.env.NOTION_DATABASE_ID?.trim();
  if (!apiKey || !databaseId) {
    return NextResponse.json(
      { error: 'Chưa cấu hình NOTION_API_KEY và NOTION_DATABASE_ID trong tệp .env.local.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const parsed = NotionSyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu tiêu đề hoặc nội dung đồng bộ Notion.' }, { status: 400 });
  }

  try {
    const res = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        parent: { database_id: databaseId },
        properties: {
          Name: {
            title: [{ text: { content: parsed.data.title } }],
          },
        },
        children: [
          {
            object: 'block',
            type: 'paragraph',
            paragraph: {
              rich_text: [{ type: 'text', text: { content: parsed.data.summary.slice(0, 1900) } }],
            },
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({ error: `Notion API báo lỗi: ${errText.slice(0, 200)}` }, { status: 502 });
    }

    const page = (await res.json()) as { url?: string };
    return NextResponse.json({ ok: true, url: page.url ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi kết nối Notion.' },
      { status: 500 }
    );
  }
}
