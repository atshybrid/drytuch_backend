import {
  AGENT_KNOWLEDGE_CHUNKS,
  type AgentKnowledgeChunk,
} from './manufacturing-agent-knowledge.data';

function normalize(q: string) {
  return q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreChunk(normQ: string, chunk: AgentKnowledgeChunk): number {
  let score = 0;
  for (const phrase of chunk.phrases.split(/\s+/)) {
    const p = phrase.trim();
    if (p.length < 2) continue;
    if (normQ.includes(p)) score += p.length >= 6 ? 3 : 2;
  }
  return score;
}

export type AgentRagResult = {
  metricHint: string | null;
  chunks: AgentKnowledgeChunk[];
  confidence: 'high' | 'medium' | 'low';
};

/** Keyword RAG — pick metric + top glossary snippets for the LLM / clarifications. */
export function retrieveAgentKnowledge(question: string, limit = 4): AgentRagResult {
  const normQ = normalize(question);
  if (!normQ) {
    return { metricHint: null, chunks: [], confidence: 'low' };
  }

  const ranked = AGENT_KNOWLEDGE_CHUNKS
    .map((chunk) => ({ chunk, score: scoreChunk(normQ, chunk) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  const top = ranked.slice(0, limit).map((r) => r.chunk);
  const best = ranked[0];
  const metricHint = best && best.score >= 2 ? best.chunk.metric : null;
  const confidence =
    best && best.score >= 6 ? 'high' : best && best.score >= 3 ? 'medium' : 'low';

  return { metricHint, chunks: top, confidence };
}

export function mergeKeywordAndVectorRag(
  keyword: AgentRagResult,
  vectorChunks: AgentKnowledgeChunk[],
  vectorBestMetric: string | null,
  minVectorScore = 0.72,
): AgentRagResult {
  if (!vectorChunks.length) return keyword;
  const merged = [...vectorChunks];
  for (const k of keyword.chunks) {
    if (!merged.some((m) => m.snippet === k.snippet)) merged.push(k);
  }
  const metricHint = keyword.metricHint ?? vectorBestMetric;
  const confidence =
    keyword.confidence === 'high' || vectorChunks.length >= 2
      ? 'high'
      : keyword.confidence === 'medium' || vectorChunks.length >= 1
        ? 'medium'
        : keyword.confidence;
  if (vectorChunks.length && keyword.confidence === 'low' && vectorBestMetric) {
    return { metricHint, chunks: merged.slice(0, 6), confidence: 'medium' };
  }
  if (vectorChunks.length && !keyword.metricHint && vectorBestMetric) {
    return { metricHint: vectorBestMetric, chunks: merged.slice(0, 6), confidence };
  }
  void minVectorScore;
  return { ...keyword, chunks: merged.slice(0, 6), metricHint: metricHint ?? keyword.metricHint };
}

export function mergeMetricHint(
  regexHint: string | null | undefined,
  rag: AgentRagResult,
  question = '',
): string | null {
  if (regexHint) return regexHint;
  const n = question.toLowerCase();
  const salesSignals = /\bsales?\b|revenue|turnover|అమ్మక|ammak|bill count|enti sale|enta sale/i.test(
    n,
  );
  if (rag.metricHint === 'sales' && !salesSignals) {
    return rag.confidence === 'high' && salesSignals ? 'sales' : null;
  }
  if (rag.confidence === 'high' || rag.confidence === 'medium') return rag.metricHint;
  return rag.metricHint;
}
