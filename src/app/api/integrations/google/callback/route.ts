import { NextResponse, type NextRequest } from 'next/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (!code || !clientId || !clientSecret) {
    return NextResponse.redirect(`${appUrl}/settings?integration=google&status=error`);
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${appUrl}/api/integrations/google/callback`,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}/settings?integration=google&status=error`);
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    const response = NextResponse.redirect(`${appUrl}/settings?integration=google&status=connected`);
    if (tokens.access_token) {
      response.cookies.set('pd_google_token', tokens.access_token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: appUrl.startsWith('https://'),
        maxAge: 3600,
      });
    }
    return response;
  } catch {
    return NextResponse.redirect(`${appUrl}/settings?integration=google&status=error`);
  }
}
