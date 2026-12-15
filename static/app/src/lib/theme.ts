/**
 * Follows Jira's colour mode. Inside Forge, `view.theme.enable()` loads the
 * Atlassian token CSS and keeps `data-color-mode` on <html> in step with the
 * user's Jira theme, so Chesterton's brand tokens switch at the same moment.
 * In local preview, Atlaskit's `setGlobalTheme` does the same job and the mode
 * follows the OS until toggled.
 */
import { inForge } from '../api/client';

export type Mode = 'light' | 'dark';

export async function enableTheme(): Promise<void> {
  if (inForge()) {
    const { view } = await import('@forge/bridge');
    await view.theme.enable();
    return;
  }
  const saved = localStorage.getItem('chesterton:mode') as Mode | null;
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  await setMode(saved ?? (prefersDark ? 'dark' : 'light'));
}

export function currentMode(): Mode {
  return document.documentElement.dataset.colorMode === 'dark' ? 'dark' : 'light';
}

export async function setMode(mode: Mode): Promise<void> {
  const { setGlobalTheme } = await import('@atlaskit/tokens/set-global-theme');
  await setGlobalTheme({ colorMode: mode, light: 'light', dark: 'dark', spacing: 'spacing', typography: 'typography' });
  localStorage.setItem('chesterton:mode', mode);
}
