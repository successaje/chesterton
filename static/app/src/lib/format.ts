import type { FenceStatus } from '../api/types';

export const STATUS_LABEL: Record<FenceStatus, string> = {
  standing: 'Standing',
  under_review: 'Under review',
  safe_to_remove: 'Safe to remove',
  superseded: 'Superseded',
  retired: 'Retired',
};

export const STATUS_HINT: Record<FenceStatus, string> = {
  standing: 'Every reason still holds',
  under_review: 'A condition broke. The owner should re-decide',
  safe_to_remove: 'Every reason is gone. It can come down',
  superseded: 'Replaced by a newer decision',
  retired: 'Taken down on purpose',
};

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function relative(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'just now';
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86_400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86_400 * 30) return rtf.format(Math.round(diff / 86_400), 'day');
  if (abs < 86_400 * 365) return rtf.format(Math.round(diff / (86_400 * 30)), 'month');
  return rtf.format(Math.round(diff / (86_400 * 365)), 'year');
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function age(iso: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return 'today';
  if (days < 60) return `${days} day${days === 1 ? '' : 's'}`;
  if (days < 730) return `${Math.round(days / 30)} months`;
  return `${(days / 365).toFixed(1)} years`;
}

const AVATAR_COLOURS = ['#a65f1d', '#1f845a', '#5e4db2', '#0c66e4', '#c9372c', '#206a83', '#943d73'];
const NAMES: Record<string, string> = {
  'acc-priya': 'Priya Shah',
  'acc-sam': 'Sam Okafor',
  'acc-lee': 'Lee Chen',
  'demo-user': 'You',
};

/** Display names Jira gave us for this viewer, filled in as responses arrive. */
const known = new Map<string, string>();

export function rememberNames(people: Record<string, string>): void {
  for (const [id, name] of Object.entries(people)) if (name) known.set(id, name);
}

export function personName(accountId?: string): string {
  if (!accountId) return 'Someone';
  return known.get(accountId) ?? NAMES[accountId] ?? 'Teammate';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function avatarColour(seed: string): string {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLOURS[h % AVATAR_COLOURS.length]!;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
