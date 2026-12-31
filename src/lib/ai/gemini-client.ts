import { GoogleGenAI } from '@google/genai';

export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  return { apiKey, model, isConfigured: apiKey.length > 10 };
}

export function createGeminiClient() {
  const { apiKey } = getGeminiConfig();
  if (!apiKey) return null;
  return new GoogleGenAI({ vertexai: false, apiKey });
}

export function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}
