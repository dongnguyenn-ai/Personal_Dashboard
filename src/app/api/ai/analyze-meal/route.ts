import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { z } from 'zod';
import { createGeminiClient, getGeminiConfig, parseDataUrl } from '@/lib/ai/gemini-client';

const RequestSchema = z.object({
  imageDataUrl: z.string().optional(),
  description: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const { model, isConfigured } = getGeminiConfig();
  if (!isConfigured) {
    return NextResponse.json(
      {
        error:
          'Chưa cấu hình khóa GEMINI_API_KEY trong tệp .env.local. Bạn có thể tự nhập số liệu dinh dưỡng hoặc xem hướng dẫn trong trang Cài đặt.',
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Thiếu dữ liệu ảnh hoặc mô tả bữa ăn.' }, { status: 400 });
  }

  const { imageDataUrl, description } = parsed.data;
  if (!imageDataUrl && !description?.trim()) {
    return NextResponse.json(
      { error: 'Cần ít nhất ảnh bữa ăn hoặc tên món ăn để phân tích.' },
      { status: 400 }
    );
  }

  const ai = createGeminiClient();
  if (!ai) {
    return NextResponse.json({ error: 'Không khởi tạo được kết nối Gemini.' }, { status: 503 });
  }

  try {
    const promptText = `Hãy phân tích bữa ăn sau và ước tính thành phần dinh dưỡng bằng tiếng Việt.
Mô tả thêm từ người dùng: "${description?.trim() || 'Không có'}".
Lưu ý trả về ước tính thực tế nhất cho khẩu phần Việt Nam thông thường, ghi rõ giới hạn sai số (ví dụ nước sốt, dầu ăn) vào trường confidence_note.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: promptText },
    ];

    if (imageDataUrl) {
      const parsedImg = parseDataUrl(imageDataUrl);
      if (!parsedImg) {
        return NextResponse.json({ error: 'Định dạng ảnh base64 không hợp lệ.' }, { status: 400 });
      }
      parts.push({ inlineData: parsedImg });
    }

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            dish_name: { type: Type.STRING, nullable: false },
            calories_kcal: { type: Type.NUMBER, nullable: false },
            carbs_g: { type: Type.NUMBER, nullable: false },
            protein_g: { type: Type.NUMBER, nullable: false },
            fat_g: { type: Type.NUMBER, nullable: false },
            sugar_g: { type: Type.NUMBER, nullable: false },
            confidence_note: { type: Type.STRING, nullable: false },
          },
          required: [
            'dish_name',
            'calories_kcal',
            'carbs_g',
            'protein_g',
            'fat_g',
            'sugar_g',
            'confidence_note',
          ],
        },
      },
    });

    const text = response.text?.trim() ?? '{}';
    const result = JSON.parse(text);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Lỗi từ Gemini API: ${err.message}`
            : 'Không thể phân tích ảnh bữa ăn lúc này.',
      },
      { status: 500 }
    );
  }
}
