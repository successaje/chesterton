import { describe, expect, it } from 'vitest';
import { fixesOf, incidentDraft, incidentDraftComment, isIncident, type IncidentFacts } from '../src/core/incident';
import { validateFenceInput } from '../src/core/validate';

const incident: IncidentFacts = {
  key: 'INC-231',
  title: 'Checkout payments failing during provider timeouts',
  issueType: 'Incident',
  labels: [],
  done: true,
  links: [
    { key: 'SHOP-1', title: 'Retry payment calls with backoff', relation: 'is fixed by', done: true },
    { key: 'SHOP-9', title: 'Write the postmortem', relation: 'relates to', done: true },
    { key: 'SHOP-12', title: 'Move to a second provider', relation: 'is fixed by', done: false },
  ],
};

describe('incident drafts', () => {
  it('recognises incidents by type or label', () => {
    expect(isIncident({ issueType: 'Incident', labels: [] })).toBe(true);
    expect(isIncident({ issueType: 'Bug', labels: ['outage'] })).toBe(true);
    expect(isIncident({ issueType: 'Post-mortem', labels: [] })).toBe(true);
    expect(isIncident({ issueType: 'Story', labels: ['frontend'] })).toBe(false);
  });

  it('picks done work items that the link calls a fix', () => {
    expect(fixesOf(incident.links).map((l) => l.key)).toEqual(['SHOP-1']);
    // Without a "fixes" link, any finished linked work counts.
    expect(fixesOf([{ key: 'SHOP-2', title: 'x', relation: 'relates to', done: true }]).map((l) => l.key)).toEqual(['SHOP-2']);
  });

  it('drafts a valid fence that names the fix and asks about the cause, not the ticket', () => {
    const draft = incidentDraft(incident)!;
    expect(draft.title).toBe('Keep the fix for INC-231: Retry payment calls with backoff');
    expect(draft.linkedIssues).toEqual(['INC-231', 'SHOP-1']);
    expect(draft.assumptions[0]).toMatchObject({ text: 'The cause of INC-231 can still happen', role: 'reason', tier: 'manual' });
    expect(draft.rationale).toContain('check that the cause is gone, not just that the incident is closed');
    expect(validateFenceInput(draft)).toEqual([]);
    expect(incidentDraftComment(incident, draft)[0]).toBe('📝 Chesterton: INC-231 is closed, and SHOP-1 looks like the fix.');
  });

  it('drafts nothing while open, for other work, or without a finished fix', () => {
    expect(incidentDraft({ ...incident, done: false })).toBeNull();
    expect(incidentDraft({ ...incident, issueType: 'Story' })).toBeNull();
    expect(incidentDraft({ ...incident, links: incident.links.map((l) => ({ ...l, done: false })) })).toBeNull();
  });
});
