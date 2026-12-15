import type { Assumption, Check, FenceScope, GuardRule } from './types';

/** What a person (or an agent) submits to create or edit a fence. */
export interface FenceInput {
  title: string;
  statement: string;
  rationale: string;
  rejectedAlternatives?: string[];
  scope?: FenceScope;
  guards?: GuardRule[];
  assumptions?: Array<Omit<Assumption, 'id' | 'lastEvaluation'> & { id?: string }>;
  linkedIssues?: string[];
  ownerAccountId?: string;
}

export interface ValidationError {
  field: string;
  message: string;
}

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,9}-\d{1,7}$/;
const LIMITS = { title: 120, statement: 1000, rationale: 4000, list: 50 };

function checkErrors(check: Check, field: string): ValidationError[] {
  const errors: ValidationError[] = [];
  const err = (message: string) => errors.push({ field, message });
  switch (check.type) {
    case 'jql_count':
      if (!check.jql.trim()) err('Write the JQL that finds the work items to count');
      if (!Number.isFinite(check.value) || check.value < 0) err('The limit must be zero or more');
      break;
    case 'issue_status':
    case 'issue_exists':
      if (!ISSUE_KEY.test(check.issueKey)) err(`"${check.issueKey}" is not a work item key`);
      break;
    case 'user_active':
      if (!check.accountId.trim()) err('Pick the person to watch');
      break;
    case 'date':
      if (Number.isNaN(Date.parse(check.date))) err(`"${check.date}" is not a date`);
      break;
    case 'graph':
      if (!check.query.trim()) err('Pick a Teamwork Graph query');
      for (const [k, v] of Object.entries(check.params)) {
        if (!String(v).trim()) err(`Fill in "${k}"`);
      }
      break;
  }
  return errors;
}

function guardErrors(guard: GuardRule, field: string): ValidationError[] {
  switch (guard.type) {
    case 'path':
      return guard.glob.trim() ? [] : [{ field, message: 'Enter a path or glob, e.g. src/checkout/**' }];
    case 'dependency':
      return guard.name.trim() ? [] : [{ field, message: 'Enter the dependency name' }];
    case 'removal':
    case 'addition':
      return guard.pattern.trim() ? [] : [{ field, message: 'Enter the text or pattern to watch for' }];
  }
}

/** Returns every problem with a fence input. An empty array means it is valid. */
export function validateFenceInput(input: FenceInput): ValidationError[] {
  const errors: ValidationError[] = [];
  const required = (field: 'title' | 'statement' | 'rationale', label: string) => {
    const value = (input[field] ?? '').trim();
    if (!value) errors.push({ field, message: `${label} is required` });
    else if (value.length > LIMITS[field]) {
      errors.push({ field, message: `${label} must be ${LIMITS[field]} characters or fewer` });
    }
  };
  required('title', 'Title');
  required('statement', 'What was decided');
  required('rationale', 'Why');

  for (const [field, list] of [
    ['rejectedAlternatives', input.rejectedAlternatives],
    ['guards', input.guards],
    ['assumptions', input.assumptions],
    ['linkedIssues', input.linkedIssues],
  ] as const) {
    if (list && list.length > LIMITS.list) {
      errors.push({ field, message: `At most ${LIMITS.list} entries` });
    }
  }

  (input.linkedIssues ?? []).forEach((key, i) => {
    if (!ISSUE_KEY.test(key)) errors.push({ field: `linkedIssues.${i}`, message: `"${key}" is not a work item key` });
  });
  (input.guards ?? []).forEach((g, i) => errors.push(...guardErrors(g, `guards.${i}`)));
  (input.assumptions ?? []).forEach((a, i) => {
    const field = `assumptions.${i}`;
    if (!a.text?.trim()) errors.push({ field, message: 'Describe the assumption in a sentence' });
    if (a.tier === 'auto') {
      if (!a.check) errors.push({ field, message: 'An automatic assumption needs a check' });
      else errors.push(...checkErrors(a.check, field));
    } else if (a.cadenceDays !== undefined && (a.cadenceDays < 1 || a.cadenceDays > 365)) {
      errors.push({ field, message: 'Confirm between every 1 and 365 days' });
    }
  });
  return errors;
}

/** Trims strings and drops empty list entries, so stored fences are tidy. */
export function normaliseFenceInput(input: FenceInput): FenceInput {
  const clean = (xs?: string[]) => [...new Set((xs ?? []).map((x) => x.trim()).filter(Boolean))];
  return {
    ...input,
    title: input.title.trim(),
    statement: input.statement.trim(),
    rationale: input.rationale.trim(),
    rejectedAlternatives: clean(input.rejectedAlternatives),
    linkedIssues: clean((input.linkedIssues ?? []).map((k) => k.toUpperCase())),
    scope: Object.fromEntries(
      Object.entries(input.scope ?? {})
        .map(([k, v]) => [k, clean(v as string[])] as const)
        .filter(([, v]) => v.length > 0),
    ) as FenceScope,
  };
}
