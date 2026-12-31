import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

interface StravaActivity {
  id: number;
  name: string;
  sport_type?: string;
  type?: string;
  start_date: string;
  elapsed_time: number;
  distance?: number;
  kilojoules?: number;
}

export async function POST() {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get('pd_strava_token')?.value;
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Chưa kết nối tài khoản Strava. Hãy bấm Kết nối trước.' },
      { status: 401 }
    );
  }

  try {
    const res = await fetch('https://www.strava.com/api/v3/athlete/activities?per_page=10', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      return NextResponse.json({ error: 'Không thể kéo dữ liệu từ Strava.' }, { status: 502 });
    }
    const activities = (await res.json()) as StravaActivity[];
    const nowIso = new Date().toISOString();

    const mapped = activities.map((act) => {
      const startMs = new Date(act.start_date).getTime();
      const endIso = new Date(startMs + Math.max(60, act.elapsed_time) * 1000).toISOString();
      return {
        id: `strava-${act.id}`,
        title: act.name,
        event_type: 'workout' as const,
        start_at: act.start_date,
        end_at: endIso,
        journal_note: act.distance
          ? `Quãng đường: ${(act.distance / 1000).toFixed(2)} km (đồng bộ từ Strava).`
          : 'Đồng bộ từ Strava.',
        cost_amount: 0,
        external_source: 'strava',
        external_id: String(act.id),
        workout: {
          sport_name: act.sport_type || act.type || 'Thể thao',
          external_url: `https://www.strava.com/activities/${act.id}`,
          calories_burned: Math.round(act.kilojoules ? act.kilojoules * 0.24 : 0),
          intensity: 'medium' as const,
          distance_km: act.distance ? Math.round((act.distance / 1000) * 100) / 100 : undefined,
          source_app: 'strava',
        },
        created_at: nowIso,
        updated_at: nowIso,
      };
    });

    return NextResponse.json({ ok: true, events: mapped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi đồng bộ Strava.' },
      { status: 500 }
    );
  }
}
