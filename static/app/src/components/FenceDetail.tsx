import { motion } from 'motion/react';
import {
  Archive,
  CheckCircle2,
  Fingerprint,
  GitMerge,
  History,
  Link2,
  MessageSquareWarning,
  Pencil,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { ApiFailure, call, openIssue } from '../api/client';
import type { Fence, FenceEvent } from '../api/types';
import { personName, relative, shortDate, STATUS_HINT } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { Post } from '../illustrations/Post';
import { AssumptionRow, GuardRow, OriginLine } from './fence';
import { Avatar, Button, Dialog, Field, Skeleton, StatusLozenge, useToast } from './ui';

interface Props {
  fenceId: string;
  onClose: () => void;
  onChanged: (fence: Fence) => void;
  onEdit: (fence: Fence) => void;
  siteUrl?: string;
  /** In a Jira modal, which has its own close button. */
  hideClose?: boolean;
}

/** Everything about one fence: why it exists, whether it still holds, and its history. */
export function FenceDetail({ fenceId, onClose, onChanged, onEdit, siteUrl, hideClose }: Props) {
  const toast = useToast();
  const state = useAsync(() => call('getFence', { id: fenceId, refresh: true }), [fenceId]);
  const [busy, setBusy] = useState<string>();
  const [retiring, setRetiring] = useState(false);
  const [superseding, setSuperseding] = useState(false);

  const fence = state.data?.fence;

  async function act<T>(label: string, fn: () => Promise<T>, done: (r: T) => void) {
    setBusy(label);
    try {
      done(await fn());
    } catch (e) {
      toast(e instanceof ApiFailure ? e.error.message : 'That did not work. Try again.', 'error');
    } finally {
      setBusy(undefined);
    }
  }

  const apply = (next: Fence, message?: string) => {
    state.setData((prev) => ({ ...(prev ?? { events: [], intact: true }), fence: next }));
    onChanged(next);
    if (message) toast(message);
    void call('getFence', { id: next.id }).then((r) => state.setData(r));
  };

  return (
    <>
      <div className="sheet-head">
        <div className="row">
          {fence ? <span className="key">{fence.key}</span> : <Skeleton width={64} />}
          {fence && <StatusLozenge status={fence.status} />}
          <span className="grow" />
          {fence && (
            <>
              <Button
                variant="subtle"
                size="sm"
                icon={<RefreshCw className={busy === 'refresh' ? 'spin' : ''} />}
                onClick={() => act('refresh', () => call('getFence', { id: fence.id, refresh: true }), (r) => (state.setData(r), onChanged(r.fence), toast('Checked just now', 'info')))}
                disabled={!!busy}
              >
                Re-check
              </Button>
              <Button variant="subtle" size="sm" icon={<Pencil />} onClick={() => onEdit(fence)}>
                Edit
              </Button>
            </>
          )}
          {!hideClose && <Button variant="subtle" iconOnly icon={<X />} onClick={onClose} aria-label="Close" />}
        </div>
      </div>

      <div className="sheet-body">
        {!fence ? (
          <DetailSkeleton />
        ) : (
          <motion.div className="stack gap-24" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <header className="stack gap-12">
              <h2 className="h1">{fence.title}</h2>
              <div className="row wrap gap-12">
                <span className="row gap-4 body-sm subtle">
                  <Avatar accountId={fence.ownerAccountId} size={20} /> {personName(fence.ownerAccountId)} owns this
                </span>
                <OriginLine fence={fence} />
                <span className="body-sm subtlest">since {shortDate(fence.createdAt)}</span>
              </div>
            </header>

            <StatusBanner fence={fence} onRetire={() => setRetiring(true)} />

            <section className="stack gap-12">
              <h3 className="eyebrow">What was decided</h3>
              <p className="statement">{fence.statement}</p>
              <h3 className="eyebrow">Why</h3>
              <p className="rationale">{fence.rationale}</p>
              {fence.rejectedAlternatives.length > 0 && (
                <>
                  <h3 className="eyebrow">Considered and rejected</h3>
                  <div className="row wrap gap-4">
                    {fence.rejectedAlternatives.map((r) => (
                      <span key={r} className="chip chip-rejected">
                        {r}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </section>

            <section className="stack gap-12">
              <div className="spread">
                <h3 className="eyebrow">What must stay true</h3>
                <span className="body-sm subtlest">{fence.assumptions.length} assumption{fence.assumptions.length === 1 ? '' : 's'}</span>
              </div>
              {fence.assumptions.length === 0 ? (
                <div className="callout callout-timber">
                  <Sparkles className="callout-icon" color="var(--brand)" />
                  <div className="stack gap-4">
                    <strong>Add one assumption so this fence can wake itself up.</strong>
                    <span className="subtle">Ask: what would have to change for this decision to be wrong?</span>
                    <div>
                      <Button size="sm" variant="timber" onClick={() => onEdit(fence)}>
                        Add an assumption
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                fence.assumptions.map((a) => (
                  <AssumptionRow
                    key={a.id}
                    assumption={a}
                    fenceStatus={fence.status}
                    busy={busy === a.id}
                    onConfirm={
                      fence.status === 'retired' || fence.status === 'superseded'
                        ? undefined
                        : (answer) =>
                            act(a.id, () => call('confirmAssumption', { id: fence.id, assumptionId: a.id, answer }), (f) =>
                              apply(f, answer === 'still_true' ? 'Thanks. Confirmed for another cycle.' : 'Marked no longer true. The owner will see it.'),
                            )
                    }
                  />
                ))
              )}
            </section>

            {fence.guards.length > 0 && (
              <section className="stack gap-8">
                <h3 className="eyebrow">Guards in code</h3>
                {fence.guards.map((g, i) => (
                  <GuardRow key={i} guard={g} fenceStatus={fence.status} />
                ))}
                <span className="body-sm subtlest">Enforced in Bitbucket merge checks and for coding agents over MCP.</span>
              </section>
            )}

            {fence.linkedIssues.length > 0 && (
              <section className="stack gap-8">
                <h3 className="eyebrow">Linked work</h3>
                <div className="row wrap gap-4">
                  {fence.linkedIssues.map((k) => (
                    <button key={k} className="chip chip-link" onClick={() => void openIssue(k, siteUrl)}>
                      <Link2 /> {k}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="stack gap-12">
              <div className="spread">
                <h3 className="eyebrow row gap-4">
                  <History size={14} /> History
                </h3>
                {state.data && (
                  <span className={`row gap-4 body-sm ${state.data.intact ? 'integrity-ok' : 'integrity-bad'}`} title="Every event is hashed with the one before it, so edits to history are detectable.">
                    {state.data.intact ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
                    {state.data.intact ? 'Tamper-evident trail intact' : 'History was altered'}
                  </span>
                )}
              </div>
              <Timeline events={state.data?.events ?? []} />
            </section>

            {fence.status !== 'retired' && fence.status !== 'superseded' && (
              <section className="row wrap gap-8 danger-zone">
                <Button icon={<GitMerge />} onClick={() => setSuperseding(true)}>
                  Replace with another fence
                </Button>
                <Button icon={<Archive />} variant="subtle" onClick={() => setRetiring(true)}>
                  Take this fence down
                </Button>
              </section>
            )}
          </motion.div>
        )}
      </div>

      {fence && (
        <RetireDialog
          open={retiring}
          fence={fence}
          onClose={() => setRetiring(false)}
          onDone={(f) => {
            setRetiring(false);
            apply(f, `${f.key} is down. The reason is on record.`);
          }}
        />
      )}
      {fence && (
        <SupersedeDialog
          open={superseding}
          fence={fence}
          onClose={() => setSuperseding(false)}
          onDone={(f) => {
            setSuperseding(false);
            apply(f, `${f.key} now points to ${f.supersededBy}.`);
          }}
        />
      )}
    </>
  );
}

function StatusBanner({ fence, onRetire }: { fence: Fence; onRetire: () => void }) {
  if (fence.status === 'standing') {
    return (
      <div className="banner banner-standing">
        <Post mood="calm" size={56} />
        <div className="stack gap-4">
          <strong>Still standing</strong>
          <span className="subtle">{STATUS_HINT.standing}. Chesterton re-checks every night and on every related change.</span>
        </div>
      </div>
    );
  }
  if (fence.status === 'under_review') {
    const broken = fence.assumptions.filter((a) => a.lastEvaluation?.state === 'broken');
    return (
      <div className="banner banner-under_review">
        <Post mood="alert" size={56} />
        <div className="stack gap-4">
          <strong>This decision needs a fresh look</strong>
          <span className="subtle">
            {broken.map((a) => `"${a.text}" no longer holds: ${a.lastEvaluation?.observed}`).join('. ') || STATUS_HINT.under_review}.
          </span>
        </div>
      </div>
    );
  }
  if (fence.status === 'safe_to_remove') {
    return (
      <div className="banner banner-safe_to_remove">
        <Post mood="happy" size={56} sign="BYE!" />
        <div className="stack gap-4 grow">
          <strong>Safe to remove</strong>
          <span className="subtle">Every reason this fence was put up is gone. Its guards only warn now; take it down to end them.</span>
        </div>
        <Button variant="timber" icon={<CheckCircle2 />} onClick={onRetire}>
          Take it down
        </Button>
      </div>
    );
  }
  return (
    <div className="banner banner-retired">
      <Post mood="sleepy" size={56} />
      <div className="stack gap-4">
        <strong>{fence.status === 'superseded' ? `Replaced by ${fence.supersededBy}` : 'Taken down'}</strong>
        <span className="subtle">{STATUS_HINT[fence.status]}. Kept for the record.</span>
      </div>
    </div>
  );
}

const EVENT_TEXT: Record<FenceEvent['type'], (e: FenceEvent) => string> = {
  created: () => 'Put up this fence',
  updated: (e) => (e.data.linked ? `Linked ${String(e.data.linked)}` : 'Edited the fence'),
  evaluated: () => 'Re-checked',
  status_changed: (e) =>
    e.data.to === 'retired'
      ? `Took it down: "${String(e.data.reason ?? '')}"`
      : e.data.to === 'superseded'
        ? `Replaced it with ${String(e.data.supersededBy ?? 'another fence')}`
        : `Status became ${String(e.data.to).replace(/_/g, ' ')}${e.data.explanation ? `: ${String(e.data.explanation)}` : ''}`,
  confirmed: (e) => `${e.data.answer === 'still_true' ? 'Confirmed' : 'Marked no longer true'}: "${String(e.data.assumption ?? 'an assumption')}"${e.data.note ? `. ${String(e.data.note)}` : ''}`,
  override: (e) => `Went ahead anyway in ${String(e.data.where)}: "${String(e.data.reason)}"`,
  contradiction_flagged: (e) => `Flagged ${String(e.data.where)}: ${String(e.data.reason)}`,
  guard_tripped: (e) => `Guard tripped in ${String(e.data.where ?? 'a change')}`,
};

const EVENT_ICON: Partial<Record<FenceEvent['type'], typeof History>> = {
  override: MessageSquareWarning,
  contradiction_flagged: MessageSquareWarning,
  confirmed: CheckCircle2,
  status_changed: Fingerprint,
};

function Timeline({ events }: { events: FenceEvent[] }) {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  if (sorted.length === 0) return <span className="subtlest body-sm">No history yet.</span>;
  return (
    <ol className="timeline">
      {sorted.slice(0, 30).map((e) => {
        const Icon = EVENT_ICON[e.type];
        return (
          <li key={e.id} className={`timeline-item timeline-${e.type}`}>
            <span className="timeline-dot">{Icon ? <Icon size={12} /> : null}</span>
            <div className="stack gap-4 grow">
              <span>
                <strong>{e.actorAccountId ? personName(e.actorAccountId) : 'Chesterton'}</strong> {EVENT_TEXT[e.type](e)}
              </span>
              <span className="body-sm subtlest" title={new Date(e.at).toLocaleString()}>
                {relative(e.at)} · <span className="mono">{e.hash.slice(0, 8)}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function DetailSkeleton() {
  return (
    <div className="stack gap-16">
      <Skeleton height={32} width="80%" />
      <Skeleton height={14} width="50%" />
      <Skeleton height={72} radius={12} />
      <Skeleton height={14} width={120} />
      <Skeleton height={44} />
      <Skeleton height={64} radius={8} />
      <Skeleton height={64} radius={8} />
    </div>
  );
}

function RetireDialog({ open, fence, onClose, onDone }: { open: boolean; fence: Fence; onClose: () => void; onDone: (f: Fence) => void }) {
  const [reason, setReason] = useState(fence.status === 'safe_to_remove' ? 'Every reason it was put up is gone.' : '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason.trim()) return setError('Say why it is coming down, for whoever asks next.');
    setBusy(true);
    try {
      onDone(await call('retireFence', { id: fence.id, reason }));
    } catch (e) {
      setError(e instanceof ApiFailure ? (e.error.fields?.reason ?? e.error.message) : 'Could not take it down');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Take down ${fence.key}?`}
      subtitle="It stays on record with your reason, so the next person knows why it is gone."
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="timber" loading={busy} onClick={submit}>
            Take it down
          </Button>
        </>
      }
    >
      <Field label="Why is it coming down?" required error={error}>
        {(p) => <textarea className="textarea" {...p} value={reason} onChange={(e) => (setReason(e.target.value), setError(undefined))} rows={3} />}
      </Field>
    </Dialog>
  );
}

function SupersedeDialog({ open, fence, onClose, onDone }: { open: boolean; fence: Fence; onClose: () => void; onDone: (f: Fence) => void }) {
  const [by, setBy] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!/^FENCE-\d+$/i.test(by.trim())) return setError('Enter the key of the newer fence, like FENCE-12');
    setBusy(true);
    try {
      onDone(await call('supersedeFence', { id: fence.id, by: by.trim().toUpperCase() }));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.error.message : 'Could not replace it');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Replace ${fence.key}`}
      subtitle="Point to the newer decision. Anyone who finds this fence will be sent there."
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            Replace
          </Button>
        </>
      }
    >
      <Field label="Newer fence" required error={error}>
        {(p) => <input className="input" {...p} placeholder="FENCE-12" value={by} onChange={(e) => (setBy(e.target.value), setError(undefined))} />}
      </Field>
    </Dialog>
  );
}
