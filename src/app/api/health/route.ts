import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { getGeminiConfig } from '@/lib/ai/gemini-client';

export async function GET() {
  return NextResponse.json({
    ok: true,
    configured: {
      supabase: isSupabaseConfigured(),
      gemini: getGeminiConfig().isConfigured,
      googleCalendar: Boolean(
        process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
      ),
      strava: Boolean(
        process.env.STRAVA_CLIENT_ID?.trim() && process.env.STRAVA_CLIENT_SECRET?.trim()
      ),
      notion: Boolean(
        process.env.NOTION_API_KEY?.trim() && process.env.NOTION_DATABASE_ID?.trim()
      ),
    },
  });
}
