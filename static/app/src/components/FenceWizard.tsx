import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiFailure, call } from '../api/client';
import type { Assumption, Check as CheckType, Evaluation, Fence, FenceDraft, FenceInput, GuardRule, Proposal } from '../api/types';
import { Post } from '../illustrations/Post';
import { StateIcon } from './fence';
import { Button, Dialog, Field, TierBadge, useToast } from './ui';

type Draft = Omit<Assumption, 'id' | 'lastEvaluation'> & { id?: string; key: string };

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: (fence: Fence) => void;
  /** Editing an existing fence instead of creating one. */
  fence?: Fence;
  /** Work item to attach the new fence to. */
  issueKey?: string;
  /** Pre-filled title, e.g. from the work item the user is on. */
  initialTitle?: string;
  /** A draft to start from, e.g. one Chesterton offered for a closed incident. */
  draft?: FenceDraft;
  /** Fill the page: the wizard is running in a Jira modal. */
  inline?: boolean;
}

const STEPS = ['Decision', 'Assumptions', 'Guards'] as const;

const EXAMPLES = [
  'Fewer than 3 mobile clients',
  'PAY-88 is not fixed yet',
  'Until 2027-03-31',
  'Team Payments owns checkout-service',
  'The vendor contract still requires EU hosting',
  'No open P1 incidents in SHOP',
];

let draftSeq = 0;
const newKey = () => `d${++draftSeq}`;

/**
 * Three steps to record a decision. The middle step is the heart of
 * Chesterton: type an assumption in plain words and watch it compile into a
 * live check, with the current result shown before saving.
 */
export function FenceWizard({ open, onClose, onSaved, fence, issueKey, initialTitle, draft, inline }: Props) {
  return (
    <Dialog open={open} onClose={onClose} inline={inline} wide title={fence ? `Edit ${fence.key}` : 'Put up a fence'} subtitle={fence ? undefined : 'Record a decision so nobody removes it without knowing why, and so it reopens itself when its reasons are gone.'}>
      <WizardBody onClose={onClose} onSaved={onSaved} fence={fence} issueKey={issueKey} initialTitle={initialTitle} draft={draft} />
    </Dialog>
  );
}

function WizardBody({ onClose, onSaved, fence, issueKey, initialTitle, draft }: Omit<Props, 'open'>) {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(fence?.title ?? draft?.title ?? initialTitle ?? '');
  const [statement, setStatement] = useState(fence?.statement ?? draft?.statement ?? '');
  const [rationale, setRationale] = useState(fence?.rationale ?? draft?.rationale ?? '');
  const [rejected, setRejected] = useState<string[]>(fence?.rejectedAlternatives ?? []);
  const [assumptions, setAssumptions] = useState<Draft[]>(() =>
    fence
      ? fence.assumptions.map(({ lastEvaluation: _e, ...a }) => ({ ...a, key: a.id }))
      : (draft?.assumptions ?? []).map(({ id: _id, ...a }, i) => ({ ...a, key: `draft-${i}` }) as Draft),
  );
  const [guards, setGuards] = useState<GuardRule[]>(fence?.guards ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const stepValid = [title.trim() && statement.trim() && rationale.trim(), true, true];

  const next = () => {
    if (step === 0 && !stepValid[0]) {
      setErrors({
        ...(title.trim() ? {} : { title: 'Give it a short title' }),
        ...(statement.trim() ? {} : { statement: 'Say what was decided' }),
        ...(rationale.trim() ? {} : { rationale: 'Say why. This is what the next person needs.' }),
      });
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const save = async () => {
    const input: FenceInput = {
      title,
      statement,
      rationale,
      rejectedAlternatives: rejected,
      guards,
      assumptions: assumptions.map(({ key: _k, ...a }) => a),
      linkedIssues: fence?.linkedIssues ?? draft?.linkedIssues ?? (issueKey ? [issueKey] : []),
      scope: fence?.scope,
    };
    setSaving(true);
    try {
      const saved = fence ? await call('updateFence', { id: fence.id, input }) : await call('createFence', { input, issueKey });
      toast(fence ? `${saved.key} updated` : `${saved.key} is up. Chesterton is watching it.`);
      onSaved(saved);
    } catch (e) {
      if (e instanceof ApiFailure && e.error.fields) {
        setErrors(e.error.fields);
        const first = Object.keys(e.error.fields)[0] ?? '';
        setStep(first.startsWith('assumptions') ? 1 : first.startsWith('guards') ? 2 : 0);
      } else {
        toast(e instanceof Error ? e.message : 'Could not save', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wizard">
      <ol className="stepper" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className={`stepper-item ${i === step ? 'is-current' : ''} ${i < step ? 'is-done' : ''}`}>
            <button type="button" onClick={() => (i < step || stepValid[0]) && setStep(i)}>
              <span className="stepper-dot">{i < step ? <Check size={12} /> : i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.18 }} className="stack gap-16 wizard-step">
          {step === 0 && (
            <>
              <Field label="Title" required error={errors.title} help="Short and specific. People will search for it.">
                {(p) => <input className="input" {...p} autoFocus value={title} maxLength={120} placeholder="Keep the payment retry loop" onChange={(e) => (setTitle(e.target.value), setErrors({}))} />}
              </Field>
              <Field label="What was decided" required error={errors.statement}>
                {(p) => <textarea className="textarea" {...p} rows={2} value={statement} maxLength={1000} placeholder="Payment calls from checkout retry three times with exponential backoff." onChange={(e) => (setStatement(e.target.value), setErrors({}))} />}
              </Field>
              <Field label="Why" required error={errors.rationale} help="Link the incident or decision that led here. Chesterton picks up work item keys.">
                {(p) => <textarea className="textarea" {...p} rows={3} value={rationale} maxLength={4000} placeholder="INC-231: a single failed call dropped 4% of orders on Black Friday." onChange={(e) => (setRationale(e.target.value), setErrors({}))} />}
              </Field>
              <ChipInput label="Considered and rejected" help="Chesterton warns when new work proposes one of these." values={rejected} onChange={setRejected} placeholder="Type an option and press Enter" />
            </>
          )}
          {step === 1 && <AssumptionsStep drafts={assumptions} onChange={setAssumptions} errors={errors} />}
          {step === 2 && <GuardsStep guards={guards} onChange={setGuards} />}
        </motion.div>
      </AnimatePresence>

      <div className="wizard-foot">
        {step > 0 ? (
          <Button variant="subtle" icon={<ArrowLeft />} onClick={() => setStep((s) => s - 1)}>
            Back
          </Button>
        ) : (
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
        )}
        <span className="grow" />
        {step < STEPS.length - 1 && (
          <>
            {step > 0 && (
              <Button variant="subtle" onClick={save} loading={saving}>
                Save now
              </Button>
            )}
            <Button variant="primary" onClick={next}>
              Next <ArrowRight size={16} />
            </Button>
          </>
        )}
        {step === STEPS.length - 1 && (
          <Button variant="timber" icon={<Check />} onClick={save} loading={saving}>
            {fence ? 'Save changes' : 'Put up the fence'}
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Step 2: assumptions with the live compiler ──────────────────────────────

function AssumptionsStep({ drafts, onChange, errors }: { drafts: Draft[]; onChange: (d: Draft[]) => void; errors: Record<string, string> }) {
  const [text, setText] = useState('');
  const [proposal, setProposal] = useState<Proposal>();
  const [compiling, setCompiling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    if (text.trim().length < 4) {
      setProposal(undefined);
      return;
    }
    setCompiling(true);
    timer.current = setTimeout(() => {
      call('compileAssumption', { text })
        .then(setProposal)
        .catch(() => setProposal(undefined))
        .finally(() => setCompiling(false));
    }, 260);
    return () => clearTimeout(timer.current);
  }, [text]);

  const add = (p: Proposal, useProxy = false) => {
    const check = useProxy ? p.proxy?.check : p.check;
    const auto = !!check && (useProxy ? p.proxy!.needsInput.length === 0 : p.needsInput.length === 0);
    onChange([
      ...drafts,
      {
        key: newKey(),
        text: useProxy ? p.proxy!.text : text.trim(),
        role: p.role,
        tier: auto ? 'auto' : p.tier === 'auto' ? 'manual' : p.tier,
        check: check,
        cadenceDays: auto ? undefined : (p.cadenceDays ?? 30),
      },
    ]);
    setText('');
    setProposal(undefined);
  };

  return (
    <div className="stack gap-16">
      <div className="callout callout-timber">
        <Post mood="thinking" size={52} />
        <div className="stack gap-4">
          <strong>What would have to change for this decision to be wrong?</strong>
          <span className="subtle">
            Write it in plain words. Chesterton turns what it can into a live check against Jira and the Teamwork Graph, and asks a person about the rest on a schedule.
          </span>
        </div>
      </div>

      <Field label="Assumption" help={<>A <strong>reason</strong> is why the fence exists; when every reason is gone it is safe to remove. A <strong>condition</strong> must stay true; when one breaks the decision needs a fresh look.</>}>
        {(p) => (
          <div className="compile-input">
            <Wand2 size={16} className="compile-input-icon" />
            <input
              className="input"
              {...p}
              ref={(el) => {
                if (el && !el.dataset.focused) {
                  el.dataset.focused = '1';
                  setTimeout(() => el.focus(), 220);
                }
              }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && proposal && (e.preventDefault(), add(proposal))}
              placeholder="e.g. Fewer than 3 mobile clients"
            />
            {compiling && <span className="spinner compile-input-spinner" />}
          </div>
        )}
      </Field>

      {!text && (
        <div className="row wrap gap-4">
          <span className="body-sm subtlest">Try:</span>
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="chip chip-example" onClick={() => setText(ex)}>
              {ex}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence>{proposal && text.trim() && <ProposalCard key="p" proposal={proposal} onAdd={add} />}</AnimatePresence>

      {drafts.length > 0 && (
        <div className="stack gap-8">
          <h3 className="eyebrow">Will be watched</h3>
          <AnimatePresence initial={false}>
            {drafts.map((d, i) => (
              <motion.div key={d.key} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                <DraftRow
                  draft={d}
                  error={Object.entries(errors).find(([k]) => k.startsWith(`assumptions[${i}]`))?.[1]}
                  onChange={(nd) => onChange(drafts.map((x) => (x.key === d.key ? nd : x)))}
                  onRemove={() => onChange(drafts.filter((x) => x.key !== d.key))}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function ProposalCard({ proposal, onAdd }: { proposal: Proposal; onAdd: (p: Proposal, proxy?: boolean) => void }) {
  // The compiler may leave a field blank (JQL, a key, a date). Let people fill it in place.
  const [check, setCheck] = useState<CheckType | undefined>(proposal.check);
  useEffect(() => setCheck(proposal.check), [proposal]);
  const complete = !!check && isComplete(check);
  const preview = useCheckPreview(complete ? check : undefined);
  const effective: Proposal = complete ? { ...proposal, tier: 'auto', check, needsInput: [] } : proposal;
  const tier = complete ? 'auto' : proposal.tier === 'auto' ? 'manual' : proposal.tier;

  return (
    <motion.div className="proposal" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
      <div className="spread">
        <div className="row gap-12">
          <TierBadge tier={tier} />
          <span className="assumption-role">{proposal.role}</span>
        </div>
        <Button size="sm" variant="primary" icon={<Plus />} onClick={() => onAdd(effective)}>
          Add
        </Button>
      </div>
      <p className="proposal-why">{proposal.explanation}</p>

      {check?.type === 'jql_count' && (
        <div className="proposal-fill">
          <span className="mono proposal-op">count(</span>
          <input
            className="input input-sm mono grow"
            value={check.jql}
            placeholder='project = MOB AND labels = "mobile-client"'
            onChange={(e) => setCheck({ ...check, jql: e.target.value })}
            aria-label="JQL that finds the work items"
          />
          <span className="mono proposal-op">) {check.op} {check.value}</span>
        </div>
      )}
      {(check?.type === 'issue_status' || check?.type === 'issue_exists') && !check.issueKey && (
        <div className="proposal-fill">
          <input className="input input-sm mono" placeholder="INC-231" value={check.issueKey} onChange={(e) => setCheck({ ...check, issueKey: e.target.value.toUpperCase() })} aria-label="Work item key" />
        </div>
      )}
      {check?.type === 'date' && !check.date && (
        <div className="proposal-fill">
          <input type="date" className="input input-sm" value={check.date} onChange={(e) => setCheck({ ...check, date: e.target.value })} aria-label="Date" />
        </div>
      )}

      {preview ? (
        <motion.div key={preview.evaluation.observed} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className={`proposal-preview proposal-preview-${preview.evaluation.state}`}>
          <StateIcon state={preview.evaluation.state} />
          <div className="stack gap-4">
            <span className="mono">{preview.description}</span>
            <span className="body-sm">
              <strong>Right now:</strong> {preview.evaluation.observed}
            </span>
          </div>
        </motion.div>
      ) : (
        check && !complete && <span className="body-sm subtle">Fill this in and Chesterton will check it right away, then every night.</span>
      )}

      {proposal.proxy && (
        <div className="proposal-proxy">
          <Sparkles size={14} color="var(--brand)" />
          <span className="grow body-sm">
            Or watch a measurable stand-in: <strong>{proposal.proxy.text}</strong>
          </span>
          <Button size="sm" onClick={() => onAdd(proposal, true)}>
            Use this
          </Button>
        </div>
      )}
    </motion.div>
  );
}

function isComplete(check: CheckType): boolean {
  switch (check.type) {
    case 'jql_count':
      return check.jql.trim().length > 0 && !check.jql.includes('<');
    case 'issue_status':
    case 'issue_exists':
      return /^[A-Z][A-Z0-9_]+-\d+$/.test(check.issueKey);
    case 'date':
      return /^\d{4}-\d{2}-\d{2}$/.test(check.date);
    case 'user_active':
      return check.accountId.length > 0;
    case 'graph':
      return Object.values(check.params).every((v) => v.trim().length > 0);
  }
}

function useCheckPreview(check?: CheckType) {
  const [preview, setPreview] = useState<{ description: string; evaluation: Evaluation }>();
  const json = useMemo(() => (check ? JSON.stringify(check) : ''), [check]);
  useEffect(() => {
    if (!check) return setPreview(undefined);
    let live = true;
    const t = setTimeout(() => {
      call('previewCheck', { check })
        .then((r) => live && setPreview(r))
        .catch(() => live && setPreview(undefined));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json]);
  return preview;
}

function DraftRow({ draft, onChange, onRemove, error }: { draft: Draft; onChange: (d: Draft) => void; onRemove: () => void; error?: string }) {
  const check = draft.check;
  return (
    <div className={`draft ${error ? 'draft-error' : ''}`}>
      <div className="spread">
        <span className="assumption-text grow">{draft.text}</span>
        <select className="select select-sm" value={draft.role} onChange={(e) => onChange({ ...draft, role: e.target.value as Draft['role'] })} aria-label="Role">
          <option value="reason">Reason</option>
          <option value="condition">Condition</option>
        </select>
        <Button size="sm" variant="subtle" iconOnly icon={<Trash2 />} onClick={onRemove} aria-label="Remove assumption" />
      </div>
      <div className="row wrap gap-12">
        <TierBadge tier={draft.tier} />
        {check?.type === 'jql_count' && (
          <input className="input input-sm mono grow" value={check.jql} onChange={(e) => onChange({ ...draft, check: { ...check, jql: e.target.value } })} aria-label="JQL" />
        )}
        {(check?.type === 'issue_status' || check?.type === 'issue_exists') && (
          <input className="input input-sm mono" style={{ width: 120 }} value={check.issueKey} onChange={(e) => onChange({ ...draft, check: { ...check, issueKey: e.target.value.toUpperCase() } })} aria-label="Work item" />
        )}
        {check?.type === 'date' && <input type="date" className="input input-sm" style={{ width: 160 }} value={check.date} onChange={(e) => onChange({ ...draft, check: { ...check, date: e.target.value } })} aria-label="Date" />}
        {draft.tier !== 'auto' && (
          <label className="row gap-4 body-sm subtle">
            Ask every
            <input type="number" min={1} max={365} className="input input-sm" style={{ width: 64 }} value={draft.cadenceDays ?? 30} onChange={(e) => onChange({ ...draft, cadenceDays: Number(e.target.value) })} />
            days
          </label>
        )}
      </div>
      {error && <span className="field-error">{error}</span>}
    </div>
  );
}

// ── Step 3: guards ──────────────────────────────────────────────────────────

function GuardsStep({ guards, onChange }: { guards: GuardRule[]; onChange: (g: GuardRule[]) => void }) {
  const [type, setType] = useState<GuardRule['type']>('removal');
  const [value, setValue] = useState('');
  const [glob, setGlob] = useState('');
  const [mode, setMode] = useState<GuardRule['mode']>('warn');

  const add = () => {
    if (!value.trim()) return;
    const g: GuardRule =
      type === 'path'
        ? { type, glob: value.trim(), mode }
        : type === 'dependency'
          ? { type, name: value.trim(), mode }
          : { type, pattern: value.trim(), glob: glob.trim() || undefined, mode };
    onChange([...guards, g]);
    setValue('');
    setGlob('');
  };

  const placeholder = { path: 'ops/cron/nightly-export*', dependency: 'mongodb', removal: 'withRetry', addition: 'eval\\(' }[type];

  return (
    <div className="stack gap-16">
      <p className="subtle" style={{ margin: 0 }}>
        Optional. Guards protect the fence in code: Bitbucket merge checks and coding agents (Claude Code, Cursor, Rovo Dev) see them before a change lands.
      </p>
      <div className="guard-builder">
        <select className="select" value={type} onChange={(e) => setType(e.target.value as GuardRule['type'])} aria-label="Guard type">
          <option value="removal">Removing code matching</option>
          <option value="addition">Adding code matching</option>
          <option value="dependency">Adding a dependency</option>
          <option value="path">Changing files at</option>
        </select>
        <input className="input mono" value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} aria-label="Pattern" />
        {(type === 'removal' || type === 'addition') && <input className="input mono" value={glob} placeholder="in src/** (optional)" onChange={(e) => setGlob(e.target.value)} aria-label="Files" />}
        <div className="segmented" role="radiogroup" aria-label="Mode">
          {(['warn', 'block'] as const).map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={mode === m ? 'is-on' : ''} onClick={() => setMode(m)}>
              {m === 'warn' ? 'Warn' : 'Block'}
            </button>
          ))}
        </div>
        <Button icon={<Plus />} onClick={add} disabled={!value.trim()}>
          Add
        </Button>
      </div>
      {guards.length === 0 ? (
        <div className="empty" style={{ padding: 16 }}>
          <Post mood="calm" size={64} />
          <span className="subtle">No guards. This fence will still warn on work items and wake up when its assumptions break.</span>
        </div>
      ) : (
        <div className="stack gap-8">
          {guards.map((g, i) => (
            <div key={i} className="row">
              <div className="grow">
                <GuardRowLite guard={g} />
              </div>
              <Button size="sm" variant="subtle" iconOnly icon={<Trash2 />} aria-label="Remove guard" onClick={() => onChange(guards.filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GuardRowLite({ guard }: { guard: GuardRule }) {
  const text =
    guard.type === 'path' ? `Changing ${guard.glob}` : guard.type === 'dependency' ? `Adding ${guard.name}` : `${guard.type === 'removal' ? 'Removing' : 'Adding'} /${guard.pattern}/${guard.glob ? ` in ${guard.glob}` : ''}`;
  return (
    <div className="guard">
      <span className="grow mono">{text}</span>
      <span className={`guard-mode guard-mode-${guard.mode}`}>{guard.mode === 'block' ? 'Blocks' : 'Warns'}</span>
    </div>
  );
}

// ── Chip input ──────────────────────────────────────────────────────────────

function ChipInput({ label, help, values, onChange, placeholder }: { label: string; help?: string; values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const commit = () => {
    const v = draft.trim().replace(/,$/, '');
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setDraft('');
  };
  return (
    <Field label={label} help={help}>
      {(p) => (
        <div className="chip-input">
          {values.map((v) => (
            <span key={v} className="chip chip-rejected">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>
                ×
              </button>
            </span>
          ))}
          <input
            {...p}
            value={draft}
            placeholder={values.length ? '' : placeholder}
            onChange={(e) => (e.target.value.endsWith(',') ? (setDraft(e.target.value), setTimeout(commit)) : setDraft(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commit();
              } else if (e.key === 'Backspace' && !draft && values.length) onChange(values.slice(0, -1));
            }}
            onBlur={commit}
          />
        </div>
      )}
    </Field>
  );
}
