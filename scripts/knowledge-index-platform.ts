/**
 * Index Gumasta platform knowledge into knowledge.* (pgvector).
 * Run: pnpm knowledge:index-platform
 */
import { config } from 'dotenv';
import { resolve } from 'path';
import { readdir, readFile } from 'fs/promises';
import { PrismaClient, KnowledgeScope } from '@prisma/client';

config({ path: resolve(process.cwd(), '.env') });

const ROOT = resolve(process.cwd());
const EMBEDDING_MODEL =
  process.env.KNOWLEDGE_EMBEDDING_MODEL?.trim() || 'text-embedding-3-small';

type SourceFile = { rel: string; industryCode: string; title: string };

function inferIndustry(rel: string): string {
  const explicit = rel.match(/docs\/knowledge\/industries\/([A-Z][A-Z0-9_]+)-business-flow\.md/i);
  if (explicit) return explicit[1].toUpperCase();

  const r = rel.toLowerCase();
  if (r.includes('cafe') || r.includes('fssai') || r.includes('kot')) return 'CAFE_OFFICE';
  if (
    r.includes('manufacturing') ||
    r.includes('mfg') ||
    r.includes('branch') ||
    r.includes('hivery') ||
    r.includes('biller') ||
    r.includes('fleet')
  ) {
    return 'MANUFACTURING';
  }
  if (r.includes('hexbee') || r.includes('ecommerce') || r.includes('store')) return 'ECOMMERCE';
  if (r.includes('salon') || r.includes('glowspa')) return 'SALON';
  return '*';
}

async function walk(dir: string, base: string, out: SourceFile[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    const rel = `${base}/${ent.name}`.replace(/^\//, '');
    if (ent.isDirectory()) {
      await walk(resolve(dir, ent.name), rel, out);
      continue;
    }
    if (!/\.(md|mdc|txt)$/i.test(ent.name)) continue;
    out.push({
      rel,
      industryCode: inferIndustry(rel),
      title: ent.name.replace(/\.(md|mdc|txt)$/i, ''),
    });
  }
}

function chunkText(text: string, maxLen = 900, overlap = 120): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];
  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + maxLen, normalized.length);
    if (end < normalized.length) {
      const slice = normalized.slice(start, end);
      const breakAt = Math.max(slice.lastIndexOf('\n\n'), slice.lastIndexOf('\n'));
      if (breakAt > maxLen * 0.4) end = start + breakAt;
    }
    chunks.push(normalized.slice(start, end).trim());
    if (end >= normalized.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks.filter(Boolean);
}

async function embedBatch(apiKey: string, texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const res = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts }),
  });
  if (!res.ok) throw new Error(`Embeddings ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { data: Array<{ embedding: number[]; index: number }> };
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

async function main() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    console.error('OPENAI_API_KEY required for platform index');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  const sources: SourceFile[] = [];

  await walk(resolve(ROOT, '.cursor/rules'), '.cursor/rules', sources);
  await walk(resolve(ROOT, 'docs'), 'docs', sources);
  await walk(resolve(ROOT, 'docs/cafe'), 'docs/cafe', sources);
  await walk(resolve(ROOT, 'docs/manufacturing'), 'docs/manufacturing', sources);
  await walk(resolve(ROOT, 'docs/knowledge'), 'docs/knowledge', sources);

  const agentChunksPath = resolve(
    ROOT,
    'apps/api/src/modules/manufacturing/manufacturing-agent-knowledge.data.ts',
  );
  sources.push({
    rel: 'apps/api/.../manufacturing-agent-knowledge.data.ts',
    industryCode: 'MANUFACTURING',
    title: 'Manufacturing agent glossary',
  });

  // de-dupe by rel
  const seen = new Set<string>();
  const files = sources.filter((s) => {
    if (seen.has(s.rel)) return false;
    seen.add(s.rel);
    return true;
  });

  let docCount = 0;
  let chunkCount = 0;

  for (const file of files) {
    let content: string;
    if (file.rel.includes('manufacturing-agent-knowledge')) {
      content = await readFile(agentChunksPath, 'utf8');
    } else {
      const abs = resolve(ROOT, file.rel);
      try {
        content = await readFile(abs, 'utf8');
      } catch {
        continue;
      }
    }

    const chunks = chunkText(content);
    if (!chunks.length) continue;

    const existing = await prisma.knowledgeDocument.findFirst({
      where: {
        scope: KnowledgeScope.PLATFORM,
        sourceKey: file.rel,
        tenantId: null,
        deletedAt: null,
      },
    });

    const doc =
      existing ??
      (await prisma.knowledgeDocument.create({
        data: {
          scope: KnowledgeScope.PLATFORM,
          industryCode: file.industryCode,
          title: file.title,
          sourceKind: 'repo_file',
          sourceKey: file.rel,
        },
      }));

    if (existing) {
      await prisma.knowledgeDocument.update({
        where: { id: doc.id },
        data: { industryCode: file.industryCode, title: file.title },
      });
    }

    await prisma.$executeRaw`DELETE FROM knowledge.chunks WHERE document_id = ${doc.id}::uuid`;

    for (let i = 0; i < chunks.length; i += 8) {
      const batch = chunks.slice(i, i + 8);
      const vectors = await embedBatch(apiKey, batch);
      for (let j = 0; j < batch.length; j++) {
        const vec = vectors[j];
        const vecLiteral = `[${vec.join(',')}]`;
        await prisma.$executeRaw`
          INSERT INTO knowledge.chunks (
            document_id, scope, industry_code, tenant_id, chunk_index,
            content, embedding, embedding_model
          ) VALUES (
            ${doc.id}::uuid,
            'PLATFORM'::knowledge.knowledge_scope,
            ${file.industryCode},
            NULL,
            ${i + j},
            ${batch[j]},
            ${vecLiteral}::vector,
            ${EMBEDDING_MODEL}
          )
        `;
        chunkCount++;
      }
    }
    docCount++;
    console.log(`Indexed ${file.rel} (${chunks.length} chunks) → ${file.industryCode}`);
  }

  // Agent glossary snippets as structured chunks
  const agentTs = await readFile(agentChunksPath, 'utf8');
  const snippetMatches = [...agentTs.matchAll(/snippet:\s*'([^']+)'/g)].map((m) => m[1]);
  const metricMatches = [...agentTs.matchAll(/metric:\s*'([^']+)'/g)].map((m) => m[1]);
  const phrasesMatches = [...agentTs.matchAll(/phrases:\s*'([^']+)'/g)].map((m) => m[1]);

  let glossaryDoc = await prisma.knowledgeDocument.findFirst({
    where: { sourceKey: 'manufacturing-agent-glossary-v1', scope: KnowledgeScope.PLATFORM, deletedAt: null },
  });
  if (!glossaryDoc) {
    glossaryDoc = await prisma.knowledgeDocument.create({
      data: {
        scope: KnowledgeScope.PLATFORM,
        industryCode: 'MANUFACTURING',
        title: 'Agent structured glossary',
        sourceKind: 'agent_glossary',
        sourceKey: 'manufacturing-agent-glossary-v1',
      },
    });
  }

  await prisma.$executeRaw`DELETE FROM knowledge.chunks WHERE document_id = ${glossaryDoc.id}::uuid`;

  const glossaryTexts = snippetMatches.map(
    (s, idx) => `${s}\n\nKeywords: ${phrasesMatches[idx] ?? ''}`,
  );
  if (glossaryTexts.length) {
    const vectors = await embedBatch(apiKey, glossaryTexts);
    for (let i = 0; i < glossaryTexts.length; i++) {
      await prisma.$executeRaw`
        INSERT INTO knowledge.chunks (
          document_id, scope, industry_code, tenant_id, chunk_index,
          content, metric_hint, phrases, embedding, embedding_model
        ) VALUES (
          ${glossaryDoc.id}::uuid,
          'PLATFORM'::knowledge.knowledge_scope,
          'MANUFACTURING',
          NULL,
          ${i},
          ${glossaryTexts[i]},
          ${metricMatches[i] ?? null},
          ${phrasesMatches[i] ?? null},
          ${`[${vectors[i].join(',')}]`}::vector,
          ${EMBEDDING_MODEL}
        )
      `;
      chunkCount++;
    }
    docCount++;
  }

  console.log(`\nDone: ${docCount} documents, ${chunkCount} chunks`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
