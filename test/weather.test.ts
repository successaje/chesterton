import { describe, expect, it } from 'vitest';
import { forecast } from '../src/core/weather';
import { assumption, fence } from './helpers';

const now = new Date('2026-12-15T07:00:00Z');
const ev = (state: 'holds' | 'broken' | 'unknown' | 'due') => ({ state, observed: state, checkedAt: now.toISOString() });

describe('forecast', () => {
  it('is clear when every fence stands', () => {
    const f = forecast([fence(), fence({ id: 'f2' })], now);
    expect(f).toMatchObject({ sky: 'clear', headline: 'Clear skies: all 2 fences standing', standing: 2, date: '2026-12-15' });
  });

  it('says so when there are no fences', () => {
    expect(forecast([], now).headline).toBe('No fences yet');
  });

  it('reports storms, clearings, due confirmations and fog', () => {
    const f = forecast(
      [
        fence({ id: 'a', status: 'under_review' }),
        fence({ id: 'b', status: 'safe_to_remove' }),
        fence({
          id: 'c',
          ownerAccountId: 'owner',
          assumptions: [
            assumption({ id: 'm', tier: 'manual', lastEvaluation: ev('due') }),
            assumption({ id: 'n', tier: 'manual', confirmerAccountId: 'cfo', lastEvaluation: ev('due') }),
            assumption({ id: 'u', lastEvaluation: ev('unknown') }),
          ],
        }),
        fence({ id: 'd', status: 'retired', assumptions: [assumption({ id: 'x', lastEvaluation: ev('due') })] }),
      ],
      now,
    );
    expect(f.sky).toBe('stormy');
    expect(f.headline).toBe('1 decision to revisit · 1 fence safe to remove · 2 confirmations due · 1 check could not run');
    expect(f.due.map((d) => d.confirmerAccountId)).toEqual(['owner', 'cfo']);
    expect(f.fog).toHaveLength(1);
  });

  it('is cloudy with only clearings', () => {
    expect(forecast([fence({ status: 'safe_to_remove' })], now).sky).toBe('cloudy');
  });
});
