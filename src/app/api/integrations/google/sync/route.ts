import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';

const SyncSchema = z.object({
  events: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      start_at: z.string(),
      end_at: z.string(),
      journal_note: z.string().optional(),
    })
  ),
});

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('pd_google_token')?.value;
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Chưa kết nối tài khoản Google Calendar. Hãy bấm Kết nối trước.' },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu đồng bộ không hợp lệ.' }, { status: 400 });
  }

  const parsed = SyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Danh sách sự kiện không hợp lệ.' }, { status: 400 });
  }

  let pushed = 0;
  for (const ev of parsed.data.events.slice(0, 20)) {
    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: ev.title,
        description: ev.journal_note || 'Đồng bộ từ Personal Dashboard',
        start: { dateTime: ev.start_at },
        end: { dateTime: ev.end_at },
      }),
    });
    if (res.ok) pushed += 1;
  }

  return NextResponse.json({ ok: true, pushed });
}
