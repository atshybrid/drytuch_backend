#!/usr/bin/env node
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');
for (const line of readFileSync(envPath, 'utf8').split('\n')) {
  const t = line.trim();
  if (!t || t.startsWith('#') || !t.includes('=')) continue;
  const i = t.indexOf('=');
  const k = t.slice(0, i).trim();
  let v = t.slice(i + 1).trim();
  if (!process.env[k]) process.env[k] = v;
}

const key = process.env.GEMINI_API_KEY?.trim();
const models = [
  process.env.GEMINI_MODEL?.trim(),
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
].filter(Boolean);
const imgArg = process.argv[2];
const img = imgArg && existsSync(imgArg)
  ? imgArg
  : '/Users/mac/.cursor/projects/Volumes-Storage-kaburlu-softwares-Gumasta-Backend/assets/image-d510f406-5300-4074-af7b-7ec496142b90.jpg';

if (!key) {
  console.error('No GEMINI_API_KEY in .env');
  process.exit(1);
}

const b64 = readFileSync(img).toString('base64');
console.log('Image bytes:', readFileSync(img).length);
console.log('Key prefix:', key.slice(0, 8) + '…');

for (const model of [...new Set(models)]) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            {
              text:
                'Read the vehicle odometer total km from this photo. Reply with digits only (e.g. 28850). Ignore speed km/h.',
            },
            { inlineData: { mimeType: 'image/jpeg', data: b64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.1, maxOutputTokens: 32 },
    }),
  });
  const raw = await res.text();
  console.log('\n---', model, 'HTTP', res.status, '---');
  if (!res.ok) {
    console.log(raw.slice(0, 400));
    continue;
  }
  try {
    const j = JSON.parse(raw);
    const text = j.candidates?.[0]?.content?.parts?.[0]?.text;
    console.log('TEXT:', text);
  } catch {
    console.log(raw.slice(0, 300));
  }
}
