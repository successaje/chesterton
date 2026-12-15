/**
 * Validates manifest.yml (and the Bitbucket app's) with Forge's own validator,
 * the same check `forge lint` and `forge deploy` run, without needing a login.
 *
 *   npm run manifest:check
 */
import { validate } from '@forge/manifest';
import path from 'node:path';

async function check(dir: string): Promise<boolean> {
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    const result = await validate(false, path.join(dir, 'manifest.yml'));
    const label = path.relative(cwd, dir) || '.';
    if (result.success) {
      console.log(`✓ ${label}/manifest.yml`);
      return true;
    }
    console.error(`✗ ${label}/manifest.yml`);
    for (const e of result.errors ?? []) console.error(`  ${e.level ?? 'error'}: ${e.message}`);
    return false;
  } finally {
    process.chdir(cwd);
  }
}

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '..');
  const results = [await check(root), await check(path.join(root, 'apps/bitbucket'))];
  if (results.includes(false)) process.exit(1);
}

void main();
