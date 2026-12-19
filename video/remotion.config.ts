import { Config } from '@remotion/cli/config';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Use the headless Chromium already on this machine instead of downloading one.
function localChrome(): string | null {
  const root = join(homedir(), 'Library/Caches/ms-playwright');
  if (!existsSync(root)) return null;
  for (const d of readdirSync(root).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) {
    for (const sub of readdirSync(join(root, d))) {
      const p = join(root, d, sub, 'chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  return null;
}

const chrome = process.env.REMOTION_CHROME ?? localChrome();
if (chrome) Config.setBrowserExecutable(chrome);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(92);
Config.setCodec('h264');
Config.setCrf(16);
