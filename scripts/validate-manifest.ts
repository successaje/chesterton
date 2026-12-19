/**
 * Validates manifest.yml (and the Bitbucket app's) with Forge's own validator,
 * the same check `forge lint` and `forge deploy` run, without needing a login.
 *
 *   npm run manifest:check
 *
 * `app.rovo` (required for rovo:skill and rovo:mcp from 5 Jan 2027) is newer
 * than the published schema in @forge/manifest 13.11, although `forge deploy`
 * accepts it. Until the schema catches up, this script checks it against the
 * documented limits itself and validates everything else as usual.
 */
import { validate } from '@forge/manifest';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';

/** Documented limits: tag up to 8 characters, description up to 100, keywords up to 50 in total. */
function rovoErrors(rovo: unknown): string[] {
  if (rovo === undefined) return [];
  const r = rovo as { tag?: unknown; description?: unknown; keywords?: unknown };
  const errors: string[] = [];
  if (typeof r.tag !== 'string' || r.tag.length === 0 || r.tag.length > 8) errors.push('app.rovo.tag must be 1 to 8 characters');
  if (typeof r.description !== 'string' || r.description.length === 0 || r.description.length > 100) errors.push('app.rovo.description must be 1 to 100 characters');
  if (!Array.isArray(r.keywords) || r.keywords.length === 0 || !r.keywords.every((k) => typeof k === 'string')) errors.push('app.rovo.keywords must be a list of words');
  else if (r.keywords.join('').length > 50) errors.push('app.rovo.keywords must be 50 characters or fewer in total');
  return errors;
}

async function check(dir: string): Promise<boolean> {
  const cwd = process.cwd();
  process.chdir(dir);
  const label = path.relative(cwd, dir) || '.';
  const manifest = parse(readFileSync(path.join(dir, 'manifest.yml'), 'utf8')) as { app?: { rovo?: unknown } };
  const ownErrors = rovoErrors(manifest.app?.rovo);
  // Validate a copy without app.rovo, next to the original so resource paths still resolve.
  const copy = path.join(dir, '.manifest.check.yml');
  if (manifest.app) delete manifest.app.rovo;
  writeFileSync(copy, stringify(manifest));
  try {
    const result = await validate(false, copy);
    if (ownErrors.length) result.errors = [...(result.errors ?? []), ...ownErrors.map((message) => ({ message, level: 'error' }))] as typeof result.errors;
    if (result.success && ownErrors.length === 0) {
      console.log(`✓ ${label}/manifest.yml`);
      return true;
    }
    console.error(`✗ ${label}/manifest.yml`);
    for (const e of result.errors ?? []) console.error(`  ${e.level ?? 'error'}: ${e.message}`);
    return false;
  } finally {
    if (existsSync(copy)) rmSync(copy);
    process.chdir(cwd);
  }
}

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '..');
  const results = [await check(root), await check(path.join(root, 'apps/bitbucket'))];
  if (results.includes(false)) process.exit(1);
}

void main();
