import * as SecureStore from 'expo-secure-store';
import type { AttentionItem } from '../hooks/use-branch-dashboard';
import type { AppLanguage } from './language-storage';

const BRIEFING_DATE_KEY = 'gumasta_branch_desk_briefing_date';
const BRIEFING_MUTE_KEY = 'gumasta_branch_desk_briefing_muted';

function briefingTodayKey(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function tri(lang: AppLanguage, te: string, hi: string, en: string): string {
  if (lang === 'te') return te;
  if (lang === 'hi') return hi;
  return en;
}

const DAILY_TIPS: Record<AppLanguage, string[]> = {
  te: [
    'చిట్కా — మధ్యాహ్నానికి ముందు ప్రాధాన్య పనులు ముగించండి, స్టాక్ మరియు హాజరు పెండింగ్ పెరగకుండా.',
    'చిట్కా — వారాంతానికి ముందే HQ కి స్టాక్ రిక్వెస్ట్ పంపండి.',
    'చిట్కా — నేటి అమ్మకాలు నిదానమైనా రిపోర్ట్ ఒకసారి చూడండి.',
    'చిట్కా — బిల్లర్లు ముందు కౌంటర్ ఓపెన్ చేయండి.',
    'చిట్కా — డిస్పాచ్ స్టాక్ అదే రోజు రిసీవ్ చేయండి.',
    'చిట్కా — ఫ్లోర్ ఒక రౌండ్ చూస్తే లో స్టాక్ అలర్ట్ తక్కువ.',
    'చిట్కా — బయలుదేరే ముందు ఖర్చులు, హాజరు, కౌంటర్ చెక్ చేయండి.',
  ],
  hi: [
    'सुझाव — दोपहर से पहले प्राथमिकता साफ करें।',
    'सुझाव — सप्ताहांत से पहले स्टॉक अनुरोध भेजें।',
    'सुझाव — आज की बिक्री रिपोर्ट एक बार देखें।',
    'सुझाव — बिलर से पहले काउंटर खोलें।',
    'सुझाव — डिस्पैच स्टॉक उसी दिन रिसीव करें।',
    'सुझाव — फ्लोर पर एक राउंड घूमें।',
    'सुझाव — जाते समय खर्च और हाजिरी चेक करें।',
  ],
  en: [
    'Quick tip — clear priorities before noon so stock and attendance do not pile up.',
    'Quick tip — send stock requests to HQ early in the week.',
    'Quick tip — glance at today’s sales report if it is quiet.',
    'Quick tip — open counter before billers start.',
    'Quick tip — receive dispatched stock the same day.',
    'Quick tip — one floor round beats waiting for low-stock alerts.',
    'Quick tip — check expenses and attendance before you leave.',
  ],
};

function dayTip(lang: AppLanguage): string {
  const day = Number(briefingTodayKey().slice(8, 10)) || new Date().getDate();
  const tips = DAILY_TIPS[lang];
  return tips[day % tips.length];
}

function timeGreeting(lang: AppLanguage): string {
  const h = Number(
    new Date().toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }),
  );
  if (h < 12) return tri(lang, 'శుభోదయం', 'सुप्रभात', 'Good morning');
  if (h < 17) return tri(lang, 'శుభ మధ్యాహ్నం', 'नमस्कार', 'Good afternoon');
  return tri(lang, 'శుభ సాయంత్రం', 'शुभ संध्या', 'Good evening');
}

/** Spoken line per priority card — manufacturing branch desk. */
export function attentionLineForSpeech(item: AttentionItem, lang: AppLanguage): string {
  const n = item.message.match(/^(\d+)/)?.[1];
  switch (item.id) {
    case 'low-stock':
      return n
        ? tri(
            lang,
            `${n} వస్తువుల స్టాక్ తక్కువ — త్వరగా రిక్వెస్ట్ చేయండి.`,
            `${n} आइटम का स्टॉक कम है — जल्दी ऑर्डर करें।`,
            `Stock is low on ${n} item${n === '1' ? '' : 's'} — reorder soon.`,
          )
        : tri(lang, 'స్టాక్ తక్కువ — రిక్వెస్ట్ చేయండి.', 'स्टॉक कम है।', 'Stock is running low.');
    case 'stock-req':
      return n
        ? tri(
            lang,
            `${n} స్టాక్ రిక్వెస్ట్ పెండింగ్ — చూడండి.`,
            `${n} स्टॉक अनुरोध लंबित।`,
            `${n} stock request${n === '1' ? '' : 's'} pending.`,
          )
        : tri(lang, 'స్టాక్ రిక్వెస్ట్ పెండింగ్.', 'स्टॉक अनुरोध लंबित।', 'Stock requests pending.');
    case 'pending-biller-counters':
      return n
        ? tri(
            lang,
            `${n} బిల్లర్ కౌంటర్ హ్యాండోవర్ మీ ఆమోదం కోసం వేచి ఉంది.`,
            `${n} बिलर काउंटर हैंडओवर आपकी मंजूरी पर।`,
            `${n} biller counter handover${n === '1' ? '' : 's'} need your approval.`,
          )
        : tri(lang, 'బిల్లర్ హ్యాండోవర్ పెండింగ్.', 'बिलर हैंडओवर लंबित।', 'Biller handovers pending.');
    case 'counter-not-closed':
      return tri(
        lang,
        'కొంతమంది బిల్లర్లు కౌంటర్ మూసివ్వలేదు — క్యాష్ ఇంకా డ్రాయర్ లో ఉంది, క్యాష్ లెడ్జర్ చూడండి.',
        'कुछ बिलरों ने काउंटर बंद नहीं किया — कैश लेजर देखें।',
        'Some billers left counters open — cash still in drawer, check cash ledger.',
      );
    case 'receivables':
      return tri(
        lang,
        `కలెక్షన్ పెండింగ్ — ${item.message.replace(/\s+/g, ' ').trim()}`,
        `कलेक्शन लंबित — ${item.message.replace(/\s+/g, ' ').trim()}`,
        `Collections pending — ${item.message.replace(/\s+/g, ' ').trim()}`,
      );
    case 'attendance':
      return n
        ? tri(
            lang,
            `${n} స్టాఫ్ ఇంకా చెక్ ఇన్ చేయలేదు.`,
            `${n} स्टाफ ने अभी चेक इन नहीं किया।`,
            `${n} staff have not checked in yet.`,
          )
        : tri(lang, 'కొంతమంది స్టాఫ్ చెక్ ఇన్ చేయలేదు.', 'कुछ स्टाफ चेक इन नहीं।', 'Some staff have not checked in.');
    default:
      return `${item.title}. ${item.message.replace(/\s+/g, ' ').trim()}`;
  }
}

/** One fluent paragraph for natural TTS (manufacturing manager home). */
export function buildDeskBriefingText(
  items: AttentionItem[],
  ctx: { branchName?: string; todaySales?: number },
  lang: AppLanguage = 'te',
): string {
  const branch = ctx.branchName?.trim() || tri(lang, 'మీ బ్రాంచ్', 'आपकी शाखा', 'your branch');
  const parts: string[] = [
    tri(
      lang,
      `${timeGreeting(lang)}. మీరు ${branch} మేనేజర్. ఈ రోజు ప్రాధాన్యతలు చెబుతాను.`,
      `${timeGreeting(lang)}. आप ${branch} मैनेजर हैं। आज की प्राथमिकताएँ।`,
      `${timeGreeting(lang)}. You are managing ${branch}. Here is your priority update.`,
    ),
  ];

  if (typeof ctx.todaySales === 'number' && ctx.todaySales > 0) {
    parts.push(
      tri(
        lang,
        'నేటి అమ్మకాలు జరుగుతున్నాయి — మంచి పని, కొనసాగించండి.',
        'आज बिक्री चल रही है — अच्छा काम।',
        'Sales are moving today — good work on the floor.',
      ),
    );
  }

  if (!items.length) {
    parts.push(
      tri(
        lang,
        'ప్రాధాన్య ఇన్‌బాక్స్ క్లియర్ — ఇప్పుడు అత్యవసరం ఏమీ లేదు.',
        'प्राथमिकता साफ — अभी जरूरी कुछ नहीं।',
        'Priority inbox is clear — nothing urgent right now.',
      ),
    );
  } else if (items.length === 1) {
    parts.push(attentionLineForSpeech(items[0], lang));
  } else {
    parts.push(
      tri(
        lang,
        `మీకు ${items.length} ప్రాధాన్య విషయాలు ఉన్నాయి.`,
        `आपके पास ${items.length} प्राथमिकताएँ हैं।`,
        `You have ${items.length} priorities.`,
      ),
    );
    for (const item of items.slice(0, 2)) {
      parts.push(attentionLineForSpeech(item, lang));
    }
    if (items.length > 2) {
      parts.push(
        tri(
          lang,
          `మరో ${items.length - 2} కార్డులు కింద స్వైప్ చేసి చూడండి.`,
          `और ${items.length - 2} — नीचे स्वाइप करें।`,
          `Plus ${items.length - 2} more — swipe the cards below.`,
        ),
      );
    }
  }

  parts.push(dayTip(lang));
  return parts.join(' ');
}

export function briefingPreviewText(items: AttentionItem[]): string {
  if (!items.length) return 'All clear — tap for today’s tip';
  const first = items[0];
  if (items.length === 1) return first.title;
  return `${items.length} pending — ${first.title} first`;
}

export async function isDeskBriefingMuted(): Promise<boolean> {
  return (await SecureStore.getItemAsync(BRIEFING_MUTE_KEY)) === '1';
}

export async function setDeskBriefingMuted(muted: boolean) {
  if (muted) await SecureStore.setItemAsync(BRIEFING_MUTE_KEY, '1');
  else await SecureStore.deleteItemAsync(BRIEFING_MUTE_KEY);
}

export async function shouldPlayAutoDeskBriefing(): Promise<boolean> {
  if (await isDeskBriefingMuted()) return false;
  const today = briefingTodayKey();
  const last = await SecureStore.getItemAsync(BRIEFING_DATE_KEY);
  if (last === today) return false;
  return true;
}

export async function markDeskBriefingPlayedToday() {
  await SecureStore.setItemAsync(BRIEFING_DATE_KEY, briefingTodayKey());
}
