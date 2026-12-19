import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, FilePenLine, MessageSquareWarning, Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { ApiFailure, call, openPanelModal, type Context, type PanelModal } from '../api/client';
import type { Fence, FenceDraft, FenceMatch } from '../api/types';
import { FenceDetail } from '../components/FenceDetail';
import { FenceWizard } from '../components/FenceWizard';
import { StateIcon } from '../components/fence';
import { Button, Dialog, Field, Sheet, Skeleton, StatusLozenge, useToast } from '../components/ui';
import { Post } from '../illustrations/Post';
import { useAsync } from '../lib/useAsync';

/**
 * Lives on every Jira work item. Answers two questions in one glance:
 * "is this guarded by a decision?" and "does this go against one?".
 */
export function IssuePanel({ ctx }: { ctx: Context }) {
  const state = useAsync(() => call('issuePanel'), [ctx.issueKey]);
  const [openId, setOpenId] = useState<string>();
  const [wizard, setWizard] = useState<{ fence?: Fence; draft?: FenceDraft } | null>(null);
  const [overriding, setOverriding] = useState<FenceMatch>();
  const [dismissed, setDismissed] = useState<string[]>([]);

  // In Jira, dialogs and the fence sheet open in a Jira modal: drawn inside this
  // frame they would be squeezed to the panel's height. The preview draws them here.
  const toast = useToast();
  const inModal = (modal: PanelModal, title: string, size?: 'small' | 'large') =>
    openPanelModal(
      modal,
      title,
      (payload) => {
      if (payload?.overridden) {
        const id = payload.overridden;
        setDismissed((d) => [...d, id]);
        toast('Noted on the fence. The owner can see why.');
      }
        if (payload?.saved) void state.reload();
      },
      size,
    ).catch(() => false);
  const openWizard = async (w: { fence?: Fence; draft?: FenceDraft }) => {
    if (!(await inModal({ kind: 'wizard', ...w }, w.fence ? `Edit ${w.fence.key}` : 'Put up a fence'))) setWizard(w);
  };
  const openFence = async (fenceId: string) => {
    if (!(await inModal({ kind: 'fence', fenceId }, 'Fence'))) setOpenId(fenceId);
  };
  const openOverride = async (match: FenceMatch) => {
    if (!(await inModal({ kind: 'override', match }, 'Go ahead anyway?', 'small'))) setOverriding(match);
  };

  const data = state.data;
  const contradictions = (data?.contradictions ?? []).filter((m) => !dismissed.includes(m.fence.id));

  if (state.error && !data) {
    return (
      <div className="panel-root empty">
        <Post mood="alert" size={72} />
        <strong>Chesterton could not load</strong>
        <span className="subtle body-sm">{state.error}</span>
        <Button size="sm" onClick={() => void state.reload()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="panel-root stack gap-12">
      {!data ? (
        <PanelSkeleton />
      ) : (
        <>
          <AnimatePresence initial={false}>
            {contradictions.map((m) => (
              <motion.div key={m.fence.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0, marginBottom: -12 }} className="contradiction">
                <div className="row-top gap-12">
                  <MessageSquareWarning size={20} className="contradiction-icon" />
                  <div className="stack gap-4 grow">
                    <strong>This may go against {m.fence.key}</strong>
                    <span className="body-sm">{m.reason}.</span>
                    <button className="contradiction-fence" onClick={() => void openFence(m.fence.id)}>
                      <span className="grow stack gap-4">
                        <span className="h4">{m.fence.title}</span>
                        <span className="body-sm subtle clamp-2">{m.fence.rationale}</span>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                    <div className="row gap-4 wrap">
                      <Button size="sm" onClick={() => void openFence(m.fence.id)}>
                        Read the decision
                      </Button>
                      <Button size="sm" variant="subtle" onClick={() => void openOverride(m)}>
                        Go ahead anyway
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {data.draft && data.attached.length === 0 && <IncidentDraft draft={data.draft} onReview={() => void openWizard({ draft: data.draft! })} />}

          {data.attached.length > 0 ? (
            <div className="stack gap-8">
              <span className="eyebrow">Guarded by</span>
              {data.attached.map(({ fence }) => (
                <AttachedFence key={fence.id} fence={fence} onOpen={() => void openFence(fence.id)} />
              ))}
            </div>
          ) : (
            contradictions.length === 0 &&
            !data.draft && (
              <div className="panel-empty">
                <Post mood="calm" size={64} />
                <div className="stack gap-4">
                  <strong>No fences here</strong>
                  <span className="body-sm subtle">Nothing on record guards this work item, and it does not go against any decision.</span>
                </div>
              </div>
            )
          )}

          <Button variant={data.attached.length ? 'subtle' : 'default'} icon={<Plus />} onClick={() => void openWizard({})} className="panel-cta">
            Record a decision from this work item
          </Button>
        </>
      )}

      <Sheet open={!!openId} onClose={() => setOpenId(undefined)} label="Fence">
        {openId && (
          <FenceDetail
            fenceId={openId}
            siteUrl={ctx.siteUrl}
            onClose={() => setOpenId(undefined)}
            onChanged={() => void state.reload()}
            onEdit={(fence) => {
              setOpenId(undefined);
              void openWizard({ fence });
            }}
          />
        )}
      </Sheet>

      <FenceWizard
        open={!!wizard}
        fence={wizard?.fence}
        draft={wizard?.draft}
        issueKey={ctx.issueKey}
        initialTitle={wizard?.fence ? undefined : ''}
        onClose={() => setWizard(null)}
        onSaved={() => {
          setWizard(null);
          void state.reload();
        }}
      />

      {overriding && (
        <OverrideDialog
          match={overriding}
          issueKey={ctx.issueKey ?? ''}
          onClose={() => setOverriding(undefined)}
          onDone={() => {
            setDismissed((d) => [...d, overriding.fence.id]);
            setOverriding(undefined);
          }}
        />
      )}
    </div>
  );
}

function AttachedFence({ fence, onOpen }: { fence: Fence; onOpen: () => void }) {
  const worst = fence.assumptions.find((a) => a.lastEvaluation?.state === 'broken') ?? fence.assumptions.find((a) => a.lastEvaluation?.state === 'due');
  return (
    <button className={`attached attached-${fence.status}`} onClick={onOpen}>
      <div className="spread">
        <span className="row gap-4">
          <ShieldCheck size={14} color="var(--brand)" />
          <span className="key">{fence.key}</span>
        </span>
        <StatusLozenge status={fence.status} />
      </div>
      <span className="h4 attached-title">{fence.title}</span>
      <span className="body-sm subtle clamp-2">{fence.statement}</span>
      {fence.assumptions.length > 0 && (
        <span className="attached-checks">
          {fence.assumptions.map((a) => (
            <StateIcon key={a.id} state={a.lastEvaluation?.state} />
          ))}
          {worst && <span className="body-sm subtle truncate">{worst.lastEvaluation?.observed}</span>}
        </span>
      )}
    </button>
  );
}

export function OverrideDialog({ match, issueKey, onClose, onDone, inline }: { match: FenceMatch; issueKey: string; onClose: () => void; onDone: () => void; inline?: boolean }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason.trim()) return setError('A sentence is enough. It goes on the fence’s record.');
    setBusy(true);
    try {
      await call('recordOverride', { id: match.fence.id, where: issueKey, reason });
      if (!inline) toast(`Noted on ${match.fence.key}. The owner can see why.`);
      onDone();
    } catch (e) {
      setError(e instanceof ApiFailure ? e.error.message : 'Could not record it');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      inline={inline}
      onClose={onClose}
      title="Go ahead anyway?"
      subtitle={`Overrides are fine when you know why the fence is there. Your reason is added to ${match.fence.key}'s history.`}
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={submit}>
            Record and continue
          </Button>
        </>
      }
    >
      <Field label="Why is this OK here?" required error={error}>
        {(p) => <textarea className="textarea" {...p} autoFocus rows={3} placeholder="Only affects the sandbox environment" value={reason} onChange={(e) => (setReason(e.target.value), setError(undefined))} />}
      </Field>
    </Dialog>
  );
}

function PanelSkeleton() {
  return (
    <div className="stack gap-8">
      <Skeleton width={80} height={12} />
      <Skeleton height={96} radius={10} />
      <Skeleton height={32} radius={6} />
    </div>
  );
}

/** A fence Chesterton drafted because this incident closed with a fix. */
function IncidentDraft({ draft, onReview }: { draft: FenceDraft; onReview: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="incident-draft stack gap-8">
      <div className="row gap-8">
        <FilePenLine size={16} aria-hidden />
        <span className="eyebrow">Suggested fence</span>
      </div>
      <strong>{draft.title}</strong>
      <span className="body-sm subtle">
        This incident is closed and {draft.fixes.join(', ')} looks like the fix. Fixes like this get cleaned up later by someone who never saw the incident. Put a fence
        up so the reason stays with the code.
      </span>
      <div>
        <Button variant="primary" size="sm" onClick={onReview}>
          Review the draft
        </Button>
      </div>
    </motion.div>
  );
}

