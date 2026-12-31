import { NextResponse, type NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  const clientId = process.env.STRAVA_CLIENT_ID?.trim();
  const clientSecret = process.env.STRAVA_CLIENT_SECRET?.trim();

  if (!code || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}/settings?integration=strava&status=error`);
  }

  try {
    const tokenRes = await fetch('https://www.strava.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}/settings?integration=strava&status=error`);
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    const response = NextResponse.redirect(`${appUrl}/settings?integration=strava&status=connected`);
    if (tokens.access_token) {
      response.cookies.set('pd_strava_token', tokens.access_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: appUrl.startsWith('https://'),
        maxAge: 21600,
      });
    }
    return response;
  } catch {
    return NextResponse.redirect(`${appUrl}/settings?integration=strava&status=error`);
  }
}
