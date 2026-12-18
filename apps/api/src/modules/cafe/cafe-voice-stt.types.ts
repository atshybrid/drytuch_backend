export type CafeSttProvider = 'openai' | 'gemini' | 'ai_service';

export type CafeSttAttempt =
  | { kind: 'text'; text: string; provider: CafeSttProvider }
  | { kind: 'empty'; provider: CafeSttProvider }
  | { kind: 'error'; provider: CafeSttProvider; httpStatus?: number }
  | { kind: 'unavailable' };
