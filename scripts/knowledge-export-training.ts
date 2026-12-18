/**
 * Export approved anonymized training rows → JSONL
 * Run: pnpm knowledge:export-training -- --industry MANUFACTURING --out ./exports/train.jsonl
 */
import { config } from 'dotenv';
import { resolve } from 'path';
import { writeFile, mkdir } from 'fs/promises';
import { dirname } from 'path';
import { PrismaClient, KnowledgeTrainingExampleStatus } from '@prisma/client';

config({ path: resolve(process.cwd(), '.env') });

async function main() {
  const args = process.argv.slice(2);
  const industryIdx = args.indexOf('--industry');
  const outIdx = args.indexOf('--out');
  const industry = industryIdx >= 0 ? args[industryIdx + 1] : undefined;
  const outPath =
    outIdx >= 0 ? resolve(process.cwd(), args[outIdx + 1]) : resolve(process.cwd(), 'exports/gumasta-training.jsonl');

  const prisma = new PrismaClient();
  const rows = await prisma.knowledgeTrainingExample.findMany({
    where: {
      status: KnowledgeTrainingExampleStatus.APPROVED_EXPORT,
      anonymized: true,
      ...(industry ? { industryCode: industry } : {}),
    },
    orderBy: { createdAt: 'asc' },
  });

  const jsonl = rows
    .map((r) =>
      JSON.stringify({
        messages: r.messages,
        metadata: {
          industry: r.industryCode,
          surface: r.surface,
          quality: r.qualityScore,
        },
      }),
    )
    .join('\n');

  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, jsonl ? `${jsonl}\n` : '', 'utf8');
  console.log(`Wrote ${rows.length} examples → ${outPath}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
