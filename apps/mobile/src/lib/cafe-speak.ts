import * as Speech from 'expo-speech';
import { getCachedLanguage, type AppLanguage } from './language-storage';
import { pickBestVoice, warmUpCafeTts } from './tts-setup';
import { Platform } from 'react-native';
import {
  billerLinesNeedEnglishVoice,
  formatBillerReadyLines,
  formatKitchenLine,
  formatKitchenLines,
  tokenToSpoken,
} from './cafe-voice-text';

const voiceByLang: Partial<Record<AppLanguage, string | undefined>> = {};

export function refreshCafeTtsVoice(lang: AppLanguage) {
  delete voiceByLang[lang];
}

function speechLocale(lang: AppLanguage): string {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

function pause(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

type SpeakOpts = { strong?: boolean; /** One continuous utterance — best for short counter alerts */ fluent?: boolean };

let ttsWarmed = false;

/** Bumped on stop or new speak — in-flight speakCafe loops exit between chunks. */
let speechEpoch = 0;

export function stopCafeSpeech() {
  speechEpoch += 1;
  Speech.stop();
}

async function resolveVoice(lang: AppLanguage): Promise<string | undefined> {
  if (!ttsWarmed) {
    ttsWarmed = true;
    await warmUpCafeTts();
    refreshCafeTtsVoice('te');
    refreshCafeTtsVoice('hi');
    refreshCafeTtsVoice('en');
  }
  if (!voiceByLang[lang]) {
    voiceByLang[lang] = await pickBestVoice(lang);
  }
  return voiceByLang[lang];
}

/** Natural-ish TTS — prefers one fluent phrase for short alerts (less robotic chopping). */
export async function speakCafe(
  text: string,
  lang?: AppLanguage,
  opts?: SpeakOpts,
): Promise<void> {
  speechEpoch += 1;
  const epoch = speechEpoch;

  const resolved = lang ?? (await getCachedLanguage()) ?? 'te';
  const voice = await resolveVoice(resolved);
  const strong = Boolean(opts?.strong);
  const fluent = Boolean(opts?.fluent) || text.length < 140;

  const parts = fluent
    ? [text.replace(/\s+/g, ' ').trim()]
    : text
        .split(/(?<=[.।!])\s+/)
        .map((p) => p.trim())
        .filter(Boolean);

  const chunks = parts.length > 0 ? parts : [text];
  const rate = strong ? PlatformRateStrong(resolved) : PlatformRate(resolved);

  for (let i = 0; i < chunks.length; i++) {
    if (speechEpoch !== epoch) return;
    const chunk = chunks[i];
    await new Promise<void>((resolve) => {
      if (speechEpoch !== epoch) {
        resolve();
        return;
      }
      Speech.speak(chunk, {
        language: speechLocale(resolved),
        voice,
        rate,
        pitch: 1.0,
        onDone: () => resolve(),
        onStopped: () => resolve(),
        onError: () => resolve(),
      });
    });
    if (speechEpoch !== epoch) return;
    if (i < chunks.length - 1) await pause(strong ? 350 : 400);
  }
}

/** iOS multiplies rate × ~0.5; Android uses engine rate where 1.0 is normal. */
function PlatformRate(_lang: AppLanguage): number {
  return Platform.OS === 'ios' ? 0.52 : 1.0;
}

function PlatformRateStrong(_lang: AppLanguage): number {
  return Platform.OS === 'ios' ? 0.54 : 1.0;
}

function tri(lang: AppLanguage, te: string, hi: string, en: string): string {
  if (lang === 'te') return te;
  if (lang === 'hi') return hi;
  return en;
}

export async function speakKitchenNewOrder(
  token: string,
  lines: Array<{ itemName?: string; quantity?: number }>,
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const itemPhrases = formatKitchenLines(lines, L);
  const items =
    itemPhrases.length > 0
      ? itemPhrases.join(', ')
      : tri(L, 'అంశాలు', 'आइटम', 'items');

  const text = tri(
    L,
    `మాస్టర్. కొత్త ఆర్డర్. టోకెన్ నంబర్ ${tok}. ${items}.`,
    `मास्टर। नया ऑर्डर। टोकन नंबर ${tok}। ${items}।`,
    `Master. New order. Token number ${tok}. ${items}.`,
  );
  await speakCafe(text, L, { strong: true });
}

/** Chef marked one line ready — loud, natural Telugu. */
export async function speakKitchenItemReady(
  itemName: string,
  quantity: number,
  token: string,
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const dish = formatKitchenLine(itemName, quantity, L);
  const text = tri(
    L,
    `మాస్టర్! టోకెన్ ${tok}. ${dish} రెడీ చేసారు. కౌంటర్ కి పంపండి.`,
    `मास्टर! टोकन ${tok}। ${dish} तैयार। काउंटर को भेजें।`,
    `Master! Token ${tok}. ${dish} is ready. Send to counter.`,
  );
  await speakCafe(text, L, { strong: true });
}

/** Counter / biller — short cue, no item list. */
export async function speakServerOrderReady(token: string, lang?: AppLanguage): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const text = tri(
    L,
    `టోకెన్ ${tok}, మొత్తం ఆర్డర్ రెడీ, సర్వ్ చేయండి`,
    `टोकन ${tok}, पूरा ऑर्डर रेडी, सर्व करें`,
    `Token ${tok}, full order ready, please serve`,
  );
  await speakCafe(text, L, { strong: true, fluent: true });
}

export async function speakServerPartialReady(
  token: string,
  readyLines?: Array<{ itemName?: string; quantity?: number }>,
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const lines = readyLines ?? [];
  const itemPhrases = formatBillerReadyLines(lines, L).slice(0, 4);
  const useEnItems = billerLinesNeedEnglishVoice(lines, L);

  const tail = tri(
    L,
    'కౌంటర్ వద్ద తీసుకోండి',
    'काउंटर पर सर्व करें',
    'Please serve at the counter',
  );

  if (useEnItems && itemPhrases.length > 0) {
    const head = tri(L, `టోకెన్ ${tok}, రెడీ`, `टोकन ${tok}, रेडी`, `Token ${tok}, ready`);
    await speakCafe(head, L, { strong: true, fluent: true });
    await pause(220);
    await speakCafe(itemPhrases.join(', '), 'en', { strong: true, fluent: true });
    await pause(220);
    await speakCafe(tail, L, { strong: true, fluent: true });
    return;
  }

  const items =
    itemPhrases.length > 0
      ? itemPhrases.join(', ')
      : tri(L, 'కొన్ని అంశాలు', 'कुछ आइटम', 'some items');

  const lead = tri(
    L,
    `టోకెన్ ${tok}, ${items} రెడీ`,
    `टोकन ${tok}, ${items} रेडी`,
    `Token ${tok}, ${items} ready`,
  );
  await speakCafe(lead, L, { strong: true, fluent: true });
  await pause(300);
  await speakCafe(tail, L, { strong: true, fluent: true });
}

/** @deprecated use speakServerPartialReady for counter alerts */
export async function speakOrderPartialReady(
  token: string,
  lines: Array<{ itemName?: string; quantity?: number }>,
  lang?: AppLanguage,
): Promise<void> {
  await speakServerPartialReady(token, lines, lang);
}

/** @deprecated use speakServerOrderReady for counter alerts */
export async function speakOrderReady(token: string, lang?: AppLanguage): Promise<void> {
  await speakServerOrderReady(token, lang);
}

/** Kitchen — order taking too long. */
export async function speakKitchenLateReminder(
  token: string,
  minutesWaiting: number,
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const text = tri(
    L,
    `మాస్టర్! టోకెన్ నంబర్ ${tok} ఆలస్యం. ${minutesWaiting} నిమిషాలు అయింది. త్వరగా రెడీ చేయండి.`,
    `मास्टर! टोकन ${tok} देरी। ${minutesWaiting} मिनट हो गए। जल्दी तैयार करें।`,
    `Master! Token ${tok} is late. ${minutesWaiting} minutes. Please hurry.`,
  );
  await speakCafe(text, L, { strong: true });
}

export async function speakTokenCall(token: string, lang?: AppLanguage): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const tok = tokenToSpoken(token, L);
  const text = tri(
    L,
    `టోకెన్ నంబర్ ${tok}. దయచేసి కౌంటర్ వద్ద తీసుకోండి.`,
    `टोकन नंबर ${tok}। काउंटर पर आ जाइए।`,
    `Token number ${tok}. Please collect at the counter.`,
  );
  await speakCafe(text, L);
}

export async function speakPassIssued(
  params: {
    customerName: string;
    planName: string;
    daysLeft: number;
    rulesSummary: string[];
  },
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const name = params.customerName.trim() || tri(L, 'కస్టమర్', 'ग्राहक', 'customer');
  const rules =
    params.rulesSummary.length > 0
      ? params.rulesSummary.slice(0, 5).join('. ')
      : tri(L, 'రోజుకు ఒక భోజనం', 'प्रतिदिन एक भोजन', 'one meal per day');
  const days = params.daysLeft;
  const text = tri(
    L,
    `${name} గారు, మీ ${params.planName} పాస్ సిద్ధం. ${days} రోజులు చెల్లుతుంది. లోపల: ${rules}. కౌంటర్ వద్ద QR చూపించండి.`,
    `${name} जी, आपका ${params.planName} पास तैयार है। ${days} दिन वैध। ${rules}। काउंटर पर QR दिखाएं।`,
    `${name}, your ${params.planName} pass is ready. Valid ${days} days. Includes: ${rules}. Show the QR at the counter.`,
  );
  await speakCafe(text, L);
}

/** Branch stock request — one natural utterance (Telugu default). */
export async function speakStockRequestReview(
  lines: Array<{ productName: string; quantity: number }>,
  totalUnits: number,
  lang?: AppLanguage,
): Promise<void> {
  const L = lang ?? (await getCachedLanguage()) ?? 'te';
  const parts = lines.slice(0, 6).map((l) => `${l.quantity} ${l.productName}`);
  const more =
    lines.length > 6
      ? tri(L, ` మరో ${lines.length - 6} వస్తువులు`, ` और ${lines.length - 6} आइटम`, ` and ${lines.length - 6} more items`)
      : '';
  const text = tri(
    L,
    `చూడండి, మీ స్టాక్ అభ్యర్థన. ${parts.join(', ')}${more}. మొత్తం ${totalUnits} యూనిట్లు. ఒక్కసారే నిర్ధారించండి, HQ కి పంపుతాం.`,
    `सुनिए, आपका स्टॉक अनुरोध। ${parts.join(', ')}${more}. कुल ${totalUnits} यूनिट। एक बार कन्फर्म करें, HQ को भेज देंगे।`,
    `Here is your stock request. ${parts.join(', ')}${more}. Total ${totalUnits} units. Confirm once and we will send it to HQ.`,
  );
  await speakCafe(text, L, { strong: true, fluent: true });
}

