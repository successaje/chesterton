import { motion } from 'motion/react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  CircleHelp,
  FileCode2,
  GitBranch,
  Package,
  Scissors,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import type { Assumption, EvaluationState, Fence, GuardRule } from '../api/types';
import { age, relative } from '../lib/format';
import { Avatar, Button, StatusLozenge, TierBadge } from './ui';

const STATE_ICON: Record<EvaluationState, { icon: typeof CheckCircle2; colour: string; label: string }> = {
  holds: { icon: CheckCircle2, colour: 'var(--success-icon)', label: 'Holds' },
  broken: { icon: XCircle, colour: 'var(--danger-text)', label: 'No longer true' },
  due: { icon: CalendarClock, colour: 'var(--warning-icon)', label: 'Confirmation due' },
  unknown: { icon: CircleHelp, colour: 'var(--text-subtlest)', label: 'Could not check' },
};

export function StateIcon({ state }: { state?: EvaluationState }) {
  if (!state) return <CircleDashed size={18} color="var(--text-subtlest)" aria-label="Not checked yet" />;
  const { icon: Icon, colour, label } = STATE_ICON[state];
  return <Icon size={18} color={colour} aria-label={label} style={{ flex: 'none' }} />;
}

/** How far a fence's assumptions currently hold: drives the meter on cards. */
export function health(fence: Fence): { holds: number; total: number; colour: string } {
  const total = fence.assumptions.length;
  const holds = fence.assumptions.filter((a) => a.lastEvaluation?.state === 'holds').length;
  const colour =
    fence.status === 'safe_to_remove'
      ? 'var(--teal-bold)'
      : fence.status === 'under_review'
        ? 'var(--warning-icon)'
        : 'var(--success-icon)';
  return { holds, total, colour };
}

export function FenceCard({ fence, onOpen, index = 0 }: { fence: Fence; onOpen: (f: Fence) => void; index?: number }) {
  const h = health(fence);
  const broken = fence.assumptions.find((a) => a.lastEvaluation?.state === 'broken');
  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ delay: Math.min(index * 0.035, 0.3), type: 'spring', stiffness: 380, damping: 32 }}
      className={`card card-pad card-interactive fence-card fence-card-${fence.status}`}
      onClick={() => onOpen(fence)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(fence))}
      tabIndex={0}
      role="button"
      aria-label={`${fence.key} ${fence.title}`}
    >
      <div className="spread">
        <span className="key">{fence.key}</span>
        <StatusLozenge status={fence.status} />
      </div>
      <h3 className="h3 fence-card-title">{fence.title}</h3>
      <p className="subtle fence-card-why">{fence.rationale}</p>
      {broken && (
        <div className={`fence-card-alert ${fence.status === 'safe_to_remove' ? 'is-clear' : ''}`}>
          {fence.status === 'safe_to_remove' ? <CheckCircle2 size={14} /> : <TriangleAlert size={14} />} <span className="truncate">{broken.lastEvaluation?.observed}</span>
        </div>
      )}
      <div className="fence-card-foot">
        <Avatar accountId={fence.ownerAccountId} size={20} />
        {h.total > 0 ? (
          <div className="row gap-4 grow" title={`${h.holds} of ${h.total} assumptions hold`}>
            <div className="meter grow">
              <motion.span initial={{ width: 0 }} animate={{ width: `${(h.holds / h.total) * 100}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} style={{ background: h.colour }} />
            </div>
            <span className="body-sm subtlest tabular nowrap">
              {h.holds} of {h.total} hold
            </span>
          </div>
        ) : (
          <span className="body-sm subtlest grow">No assumptions yet</span>
        )}
        <span className="body-sm subtlest nowrap" title="How long this fence has stood">{age(fence.createdAt) === 'today' ? 'Put up today' : `Up ${age(fence.createdAt)}`}</span>
      </div>
    </motion.article>
  );
}

export function AssumptionRow({ assumption, onConfirm, busy, fenceStatus }: { assumption: Assumption; onConfirm?: (answer: 'still_true' | 'no_longer_true') => void; busy?: boolean; fenceStatus?: Fence['status'] }) {
  const ev = assumption.lastEvaluation;
  const gone = fenceStatus === 'safe_to_remove' && assumption.role === 'reason' && ev?.state === 'broken';
  const needsPerson = assumption.tier !== 'auto';
  return (
    <div className={`assumption assumption-${gone ? 'gone' : (ev?.state ?? 'none')}`}>
      {gone ? <CheckCircle2 size={18} color="var(--teal-text)" aria-label="Reason gone" style={{ flex: 'none' }} /> : <StateIcon state={ev?.state} />}
      <div className="grow stack gap-4">
        <div className="row-top spread">
          <span className="assumption-text">{assumption.text}</span>
          <span className="assumption-role">{gone ? 'Reason gone' : assumption.role === 'reason' ? 'Reason' : 'Condition'}</span>
        </div>
        <div className="row wrap gap-12">
          <TierBadge tier={assumption.tier} />
          {ev && <span className="body-sm subtle">{ev.observed}</span>}
          {ev && <span className="body-sm subtlest">· checked {relative(ev.checkedAt)}</span>}
        </div>
        {needsPerson && onConfirm && (
          <div className="row gap-4" style={{ marginTop: 4 }}>
            <Button size="sm" icon={<CheckCircle2 />} onClick={() => onConfirm('still_true')} disabled={busy}>
              Still true
            </Button>
            <Button size="sm" variant="subtle" icon={<XCircle />} onClick={() => onConfirm('no_longer_true')} disabled={busy}>
              No longer true
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

const GUARD_ICON = { path: FileCode2, dependency: Package, removal: Scissors, addition: Sparkles } as const;

export function guardLabel(g: GuardRule): string {
  switch (g.type) {
    case 'path':
      return `Changes to ${g.glob}`;
    case 'dependency':
      return `Adding the ${g.name} dependency`;
    case 'removal':
      return `Removing "${g.pattern}"${g.glob ? ` in ${g.glob}` : ''}`;
    case 'addition':
      return `Adding "${g.pattern}"${g.glob ? ` in ${g.glob}` : ''}`;
  }
}

export function GuardRow({ guard, fenceStatus }: { guard: GuardRule; fenceStatus?: Fence['status'] }) {
  const Icon = GUARD_ICON[guard.type];
  const cleared = fenceStatus === 'safe_to_remove';
  return (
    <div className="guard">
      <Icon size={16} color="var(--text-subtle)" />
      <span className="grow">{guardLabel(guard)}</span>
      {cleared ? (
        <span className="guard-mode guard-mode-clear" title={`Would ${guard.mode} while the fence stands`}>
          <CheckCircle2 size={12} /> Cleared
        </span>
      ) : (
        <span className={`guard-mode guard-mode-${guard.mode}`}>
          {guard.mode === 'block' ? <Ban size={12} /> : <ShieldAlert size={12} />}
          {guard.mode === 'block' ? 'Blocks' : 'Warns'}
        </span>
      )}
    </div>
  );
}

export function OriginLine({ fence }: { fence: Fence }) {
  const o = fence.origin;
  const text =
    o.kind === 'incident'
      ? `Put up after ${o.issueKey}`
      : o.kind === 'decision'
        ? o.issueKey
          ? `Decided in ${o.issueKey}`
          : 'Recorded decision'
        : o.kind === 'derived'
          ? `Found in ${o.source === 'commit-history' ? 'commit history' : 'work item history'}`
          : 'Recorded by hand';
  return (
    <span className="row gap-4 body-sm subtle">
      <GitBranch size={14} /> {text}
    </span>
  );
}
