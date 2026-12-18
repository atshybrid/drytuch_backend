import { readMulterFileBuffer } from '../cafe/cafe-multer.util';

/** Fallback when apps/ai-service OCR is down — uses GEMINI_API_KEY from root .env */
export async function ocrOdometerWithGeminiVision(
  file: Express.Multer.File,
  apiKey: string,
  model = 'gemini-2.5-flash-lite',
): Promise<string | null> {
  let buffer: Buffer;
  try {
    buffer = await readMulterFileBuffer(file);
  } catch {
    return null;
  }
  if (!buffer.length) return null;
  const mime = file.mimetype || 'image/jpeg';
  const b64 = buffer.toString('base64');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text:
                'This is a photo of a vehicle odometer (trip meter). Read the main total-distance digits in km. ' +
                'Ignore speedometer km/h numbers. Reply with only digits and spaces (e.g. 28850 or 28850 7). No other text.',
            },
            { inlineData: { mimeType: mime, data: b64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.1, maxOutputTokens: 64 },
    }),
  });

  const raw = await res.text();
  if (!res.ok) {
    console.warn(`[odometer-gemini] HTTP ${res.status}: ${raw.slice(0, 200)}`);
    return null;
  }

  try {
    const json = JSON.parse(raw) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}
