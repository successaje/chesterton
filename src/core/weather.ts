import type { Assumption, Fence } from './types';

/**
 * Decision Weather: the daily digest.
 *
 * - **Storms**: fences under review. A decision's conditions broke.
 * - **Clearings**: fences that are safe to remove. A reason went away.
 * - **Confirmations due**: assumptions a person needs to re-confirm.
 * - **Fog**: assumptions that could not be checked (permissions, missing data).
 */

export interface DueConfirmation {
  fence: Fence;
  assumption: Assumption;
  confirmerAccountId: string;
}

export interface Forecast {
  date: string;
  sky: 'clear' | 'cloudy' | 'stormy';
  headline: string;
  storms: Fence[];
  clearings: Fence[];
  due: DueConfirmation[];
  fog: Array<{ fence: Fence; assumption: Assumption }>;
  standing: number;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Builds today's forecast from fences whose assumptions were already evaluated. */
export function forecast(fences: Fence[], now: Date): Forecast {
  const live = fences.filter((f) => f.status !== 'retired' && f.status !== 'superseded');
  const storms = live.filter((f) => f.status === 'under_review');
  const clearings = live.filter((f) => f.status === 'safe_to_remove');
  const due: DueConfirmation[] = [];
  const fog: Forecast['fog'] = [];
  for (const fence of live) {
    for (const assumption of fence.assumptions) {
      const state = assumption.lastEvaluation?.state;
      if (state === 'due') {
        due.push({ fence, assumption, confirmerAccountId: assumption.confirmerAccountId ?? fence.ownerAccountId });
      } else if (state === 'unknown') {
        fog.push({ fence, assumption });
      }
    }
  }
  const standing = live.filter((f) => f.status === 'standing').length;
  const sky: Forecast['sky'] = storms.length > 0 ? 'stormy' : clearings.length + due.length + fog.length > 0 ? 'cloudy' : 'clear';

  const parts: string[] = [];
  if (storms.length) parts.push(`${plural(storms.length, 'decision')} to revisit`);
  if (clearings.length) parts.push(`${plural(clearings.length, 'fence')} safe to remove`);
  if (due.length) parts.push(`${plural(due.length, 'confirmation')} due`);
  if (fog.length) parts.push(`${plural(fog.length, 'check')} could not run`);
  const headline =
    parts.length === 0
      ? live.length === 0
        ? 'No fences yet'
        : `Clear skies: all ${plural(live.length, 'fence')} standing`
      : parts.join(' · ');

  return { date: now.toISOString().slice(0, 10), sky, headline, storms, clearings, due, fog, standing };
}
