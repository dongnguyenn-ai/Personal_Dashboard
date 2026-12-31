import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { z } from 'zod';
import { createGeminiClient, getGeminiConfig } from '@/lib/ai/gemini-client';

const RequestSchema = z.object({
  drinkName: z.string().min(1).max(200),
  volumeMl: z.number().min(10).max(5000),
});

export async function POST(request: Request) {
  const { model, isConfigured } = getGeminiConfig();
  if (!isConfigured) {
    return NextResponse.json(
      {
        error:
          'Chưa cấu hình GEMINI_API_KEY trong tệp .env.local. Bạn có thể tự nhập calo/đường hoặc chọn đồ uống trong bảng định mức sẵn.',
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
    return NextResponse.json({ error: 'Vui lòng nhập tên đồ uống và dung tích hợp lệ.' }, { status: 400 });
  }

  const ai = createGeminiClient();
  if (!ai) {
    return NextResponse.json({ error: 'Không khởi tạo được kết nối Gemini.' }, { status: 503 });
  }

  try {
    const { drinkName, volumeMl } = parsed.data;
    const response = await ai.models.generateContent({
      model,
      contents: `Hãy ước tính lượng năng lượng (kcal) và lượng đường (g) cho đồ uống "${drinkName}" với dung tích ${volumeMl} ml (khẩu phần phổ biến tại Việt Nam). Ghi chú ngắn gọn bằng tiếng Việt.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            calories_kcal: { type: Type.NUMBER, nullable: false },
            sugar_g: { type: Type.NUMBER, nullable: false },
            note: { type: Type.STRING, nullable: false },
          },
          required: ['calories_kcal', 'sugar_g', 'note'],
        },
      },
    });

    const result = JSON.parse(response.text?.trim() ?? '{}');
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi khi gọi Gemini API.' },
      { status: 500 }
    );
  }
}
