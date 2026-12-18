/**
 * Cafe / office canteen demo only (tenant demo.cafe@gumasta.demo, industry CAFE_OFFICE).
 * Does not run other industry seeds. Skips mobiles already linked to another tenant.
 *
 * From repo root (one command per line — no shell comments on the same line):
 *   pnpm --filter @gumasta/database db:apply-cafe-migrations
 *   pnpm --filter @gumasta/database db:seed-cafe-demo
 */
import { loadRootEnv } from './load-env';
import { seedCafeDemo } from './seed';

loadRootEnv();

seedCafeDemo()
  .then(() => {
    console.log('✅ Cafe demo seed done');
  })
  .catch((e) => {
    console.error('❌ Cafe demo seed failed:', e);
    process.exit(1);
  });
