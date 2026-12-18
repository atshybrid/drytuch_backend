// DATA CONTRACT for the Gumasta AI screen. The screen is presentational: ONE adapter maps your backend (STT + LLM/tools + TTS) to these.
export type Lang = 'te' | 'en';
export type AnswerCard =
  | {
      type: 'sales';
      title: string;
      total: number;
      days: { id: string; label: string; total: number; highlight?: boolean }[];
      mix: { cash: number; upi: number; card: number };
    }
  | { type: 'metrics'; title: string; items: { id: string; label: string; value: number; format?: 'inr' | 'count' }[] }
  | { type: 'brief'; title?: string; lines: string[] }
  | { type: 'due'; name: string; phone?: string; due: number; limit: number; lastBill: string }
  | { type: 'bill'; no: string; meta: string; total: number; lines: { name: string; sub: string; amount: number }[] }
  | { type: 'stock'; items: { name: string; left: number; note: string }[] };
export interface GumastaReply {
  text: string;                  // may contain **bold** segments
  card?: AnswerCard;
  followUps?: string[];
  steps?: string[];              // thinking steps to show while waiting (optional)
  /** Spoken summary (shorter than full text). */
  ttsText?: string;
}
export type GumastaDeskScope = {
  from: string;
  to: string;
  legalEntityId?: string;
};

export interface GumastaProps {
  branchName: string;
  lang: Lang;
  onLangChange: (l: Lang) => void;
  suggestions: string[];
  /** Latest desk period — enables PDF/CSV export buttons when set. */
  deskScope?: GumastaDeskScope | null;
  onExportPdf?: () => void;
  onExportCsv?: () => void;
  exportBusy?: boolean;
  /** Speech-to-text. Call onPartial with live text; resolve with the final text (null if cancelled). */
  listen: (onPartial: (t: string) => void, onLevel: (n: number) => void) => { stop: () => Promise<string | null>; cancel: () => void };
  /** Backend: question -> answer. */
  ask: (q: string, lang: Lang) => Promise<GumastaReply>;
  /** Optional TTS. Resolve when speaking has finished. */
  speak?: (text: string, lang: Lang) => Promise<void>;
  onAction: (action: string, card?: AnswerCard) => void; // e.g. 'reminder', 'reprint', 'share', 'create_order'
  /** Stop TTS + mic recording when leaving the screen. */
  stopAudio?: () => void;
  onBack: () => void;
}
