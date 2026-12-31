import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { z } from 'zod';
import { createGeminiClient, getGeminiConfig, parseDataUrl } from '@/lib/ai/gemini-client';

const RequestSchema = z.object({
  imageDataUrl: z.string().min(10),
});

export async function POST(request: Request) {
  const { model, isConfigured } = getGeminiConfig();
  if (!isConfigured) {
    return NextResponse.json(
      {
        error:
          'Chưa cấu hình GEMINI_API_KEY trong tệp .env.local. Bạn vẫn có thể tự điền chỉ số buổi tập và gắn đường dẫn ngoài.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu ảnh chụp màn hình buổi tập.' }, { status: 400 });
  }

  const parsedImg = parseDataUrl(parsed.data.imageDataUrl);
  if (!parsedImg) {
    return NextResponse.json({ error: 'Định dạng ảnh không hợp lệ.' }, { status: 400 });
  }

  const ai = createGeminiClient();
  if (!ai) {
    return NextResponse.json({ error: 'Không khởi tạo được kết nối Gemini.' }, { status: 503 });
  }

  try {
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Hãy đọc ảnh chụp màn hình buổi tập thể dục (từ Lyfta, Strava, Google Fit, Apple Fitness hoặc đồng hồ thông minh) và trích xuất tên môn tập, năng lượng tiêu thụ (kcal), cường độ (low/medium/high) và ghi chú tóm tắt bằng tiếng Việt.',
            },
            { inlineData: parsedImg },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sport_name: { type: Type.STRING, nullable: false },
            calories_burned: { type: Type.NUMBER, nullable: false },
            intensity: { type: Type.STRING, enum: ['low', 'medium', 'high'], nullable: false },
            note: { type: Type.STRING, nullable: false },
          },
          required: ['sport_name', 'calories_burned', 'intensity', 'note'],
        },
      },
    });

    const result = JSON.parse(response.text?.trim() ?? '{}');
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi khi đọc ảnh buổi tập.' },
      { status: 500 }
    );
  }
}
