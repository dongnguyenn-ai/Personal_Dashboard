import { NextResponse } from 'next/server';

export async function GET() {
  const clientId = process.env.STRAVA_CLIENT_ID?.trim();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  if (!clientId) {
    return NextResponse.json(
      { error: 'Chưa cấu hình STRAVA_CLIENT_ID và STRAVA_CLIENT_SECRET trong tệp .env.local.' },
      { status: 503 }
    );
  }

  const redirectUri = `${appUrl}/api/integrations/strava/callback`;
  const authUrl =
    `https://www.strava.com/oauth/authorize?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code&scope=activity:read_all`;

  return NextResponse.redirect(authUrl);
}
