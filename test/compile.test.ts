import { describe, expect, it } from 'vitest';
import { compileAssumption, findDate, guessRole, proxyFor } from '../src/core/compile';

describe('findDate', () => {
  it.each([
    ['renews on 2027-06-30', '2027-06-30'],
    ['until 15 Jan 2027', '2027-01-15'],
    ['until January 15th, 2027', '2027-01-15'],
    ['before March 2027', '2027-03-01'],
    ['sometime soon', null],
  ])('%s → %s', (text, want) => {
    expect(findDate(text)).toBe(want);
  });
});

describe('guessRole', () => {
  it('reads a root-cause ticket that is not fixed yet as open', () => {
    expect(compileAssumption("PAY-88, the provider's timeout bug, is not fixed yet").check).toEqual({ type: 'issue_status', issueKey: 'PAY-88', expect: 'open' });
    expect(compileAssumption('PAY-88 is unresolved').check).toEqual({ type: 'issue_status', issueKey: 'PAY-88', expect: 'open' });
  });

  it('treats incident-driven text as a reason', () => {
    expect(guessRole('Exists because of INC-231')).toBe('reason');
    expect(guessRole('Protects against duplicate charges')).toBe('reason');
  });
  it('treats everything else as a condition', () => {
    expect(guessRole('While we have fewer than 5 mobile clients')).toBe('condition');
  });
});

describe('compileAssumption', () => {
  it('compiles an incident that must stay open', () => {
    const p = compileAssumption('INC-231 is still open because the provider still times out');
    expect(p).toMatchObject({ tier: 'auto', role: 'reason', check: { type: 'issue_status', issueKey: 'INC-231', expect: 'open' }, needsInput: [] });
  });

  it('compiles a work item that must ship', () => {
    expect(compileAssumption('Until SHOP-12 is shipped').check).toEqual({ type: 'issue_status', issueKey: 'SHOP-12', expect: 'done' });
    expect(compileAssumption('SHOP-12 is not done yet').check).toEqual({ type: 'issue_status', issueKey: 'SHOP-12', expect: 'open' });
  });

  it('compiles existence', () => {
    expect(compileAssumption('As long as INC-9 still exists').check).toEqual({ type: 'issue_exists', issueKey: 'INC-9' });
  });

  it('compiles dates in both directions', () => {
    expect(compileAssumption('Until the vendor contract renews on 2027-06-30').check).toEqual({ type: 'date', op: 'before', date: '2027-06-30' });
    expect(compileAssumption('Only after March 2027').check).toEqual({ type: 'date', op: 'after', date: '2027-03-01' });
  });

  it('compiles a mentioned person', () => {
    const p = compileAssumption('While Priya leads payments', { mentions: [{ accountId: 'acc-1', displayName: 'Priya' }] });
    expect(p.check).toEqual({ type: 'user_active', accountId: 'acc-1', displayName: 'Priya' });
    expect(p.needsInput).toEqual([]);
  });

  it('asks for the person when none is picked', () => {
    expect(compileAssumption('As long as @lead is still on the team').needsInput).toEqual(['accountId']);
  });

  it('compiles ownership into a Teamwork Graph query', () => {
    const p = compileAssumption('Team Payments owns the checkout service');
    expect(p.check).toEqual({
      type: 'graph',
      query: 'team_owns_component',
      params: { team: 'Payments', component: 'checkout' },
      expect: 'non_empty',
      description: 'Payments still owns checkout (Teamwork Graph)',
    });
  });

  it('asks a person about ownership when no Teamwork Graph queries are set up', () => {
    const p = compileAssumption('Team Payments owns the checkout service', { graph: false });
    expect(p.tier).toBe('manual');
    expect(p.check).toBeUndefined();
    expect(p.explanation).toContain('Once Teamwork Graph queries are set up');
  });

  it('compiles counts, using a project key when one is named', () => {
    const p = compileAssumption('While MOB has fewer than five mobile clients', { projectKeys: ['MOB'] });
    expect(p.check).toEqual({ type: 'jql_count', jql: 'project = MOB', op: '<', value: 5 });
    expect(p.needsInput).toEqual([]);
    const q = compileAssumption('At least 3 reviewers per release');
    expect(q.check).toEqual({ type: 'jql_count', jql: '', op: '>=', value: 3 });
    expect(q.needsInput).toEqual(['jql']);
  });

  it('compiles "no open X" to a zero count', () => {
    expect(compileAssumption('There are no open P1 bugs').check).toMatchObject({ type: 'jql_count', op: '==', value: 0 });
  });

  it('routes outside facts to the source tier', () => {
    const p = compileAssumption('The data warehouse budget stays under 20k a month');
    expect(p.tier).toBe('source');
    expect(p.explanation).toContain('finance data');
    expect(p.cadenceDays).toBe(30);
  });

  it('falls back to a person, with a measurable stand-in when there is one', () => {
    const p = compileAssumption('The platform team has capacity to support it');
    expect(p.tier).toBe('manual');
    expect(p.proxy?.check.type).toBe('jql_count');
  });

  it('falls back to a person with no stand-in for truly open-ended text', () => {
    const p = compileAssumption('This still feels like the right call');
    expect(p).toMatchObject({ tier: 'manual', proxy: undefined });
  });
});

describe('proxyFor', () => {
  it('has stand-ins for customer demand and stability', () => {
    expect(proxyFor('Customers do not want offline mode')?.text).toMatch(/Customer requests/);
    expect(proxyFor('The provider is stable')?.text).toMatch(/No new incidents/);
  });
});
