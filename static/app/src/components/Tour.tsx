import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, ExternalLink, Eye, FolderPlus, RefreshCw, Rocket, RotateCcw, Sparkles, Unlock, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiFailure, call, openIssue, openJiraPage } from '../api/client';
import type { SetupInfo, TourState, TourStep } from '../api/types';
import { Post } from '../illustrations/Post';
import { Button, Dialog, useToast } from './ui';

/**
 * First run. On an empty site an admin can load the sample workspace in one
 * click; after that, three steps make Chesterton react to real Jira changes.
 */

const STEPS: Array<{ step: TourStep; title: string; does: (t: TourState) => string; expect: string; icon: typeof Eye }> = [
  {
    step: 'contradiction',
    title: 'Propose something we already ruled out',
    does: (t) => `Creates “Move user sessions to MongoDB” in ${t.project}.`,
    expect: 'Chesterton comments on it with the precedent: Postgres is the only store for order data.',
    icon: Eye,
  },
  {
    step: 'wakeUp',
    title: 'Make an assumption stop being true',
    does: (t) => `Adds a third mobile-client work item to ${t.project}.`,
    expect: '“REST for the mobile API” wakes up and goes under review.',
    icon: Sparkles,
  },
  {
    step: 'clear',
    title: 'Let the reason go away',
    does: (t) => `Moves ${t.issues.dataTeam} to Done: finance no longer needs the file.`,
    expect: '“Keep the 2am CSV export” becomes safe to remove.',
    icon: Unlock,
  },
];

interface TourProps {
  setup: SetupInfo;
  siteUrl?: string;
  onChanged: (tour: TourState | null) => void;
  /** Look again for projects (after the admin creates one in Jira). */
  onRefresh: () => Promise<void>;
  /** After Start over: the sample is gone, so reload everything. */
  onReset?: () => void;
}

export function Tour({ setup, siteUrl, onChanged, onRefresh, onReset }: TourProps) {
  const tour = setup.tour;
  if (tour?.dismissed) return null;
  if (!tour) return setup.isAdmin ? <SampleWorkspace projects={setup.projects} siteUrl={siteUrl} onLoaded={onChanged} onRefresh={onRefresh} /> : null;
  return <TourSteps tour={tour} siteUrl={siteUrl} isAdmin={setup.isAdmin} onChanged={onChanged} onReset={onReset} />;
}

function message(e: unknown, fallback: string) {
  return e instanceof ApiFailure ? e.error.message : fallback;
}

function SampleWorkspace({ projects, siteUrl, onLoaded, onRefresh }: { projects: SetupInfo['projects']; siteUrl?: string; onLoaded: (t: TourState) => void; onRefresh: () => Promise<void> }) {
  const [project, setProject] = useState(projects[0]?.key ?? '');
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string>();
  const none = projects.length === 0;

  useEffect(() => {
    if (!project && projects[0]) setProject(projects[0].key);
  }, [projects, project]);

  // Jira opens "create project" in a new tab; look again when the admin is back.
  useEffect(() => {
    if (!none) return;
    const back = () => document.visibilityState === 'visible' && void onRefresh();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, [none, onRefresh]);

  const lookAgain = async () => {
    setLooking(true);
    await onRefresh().finally(() => setLooking(false));
  };

  const load = async () => {
    setError(undefined);
    setBusy(true);
    try {
      await call('seedDemo', { projectKey: project });
      const next = await call('setup');
      if (next.tour) onLoaded(next.tour);
    } catch (e) {
      setError(message(e, 'Could not load the sample workspace'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.section className="tour card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} aria-label="Get started">
      <Post mood="calm" size={96} sign="HELLO" />
      <div className="stack gap-8 grow">
        <h2 className="h2">See a fence wake up in one minute</h2>
        <p className="subtle" style={{ margin: 0, maxWidth: 560 }}>
          Load five sample decisions with their reasons and assumptions, and four work items they depend on. Then change Jira and watch Chesterton react. Everything is labelled <code>chesterton-demo</code>.
        </p>
        {none ? (
          <div className="row gap-8 wrap tour-actions">
            <span className="subtle row gap-4">
              <FolderPlus size={16} /> The samples need a Jira space (a project). Create any software space, then come back here.
            </span>
            <Button variant="timber" icon={<ExternalLink />} onClick={() => void openJiraPage('/jira/projects', siteUrl)}>
              Create a space in Jira
            </Button>
            <Button variant="subtle" icon={<RefreshCw />} loading={looking} onClick={lookAgain}>
              I made one
            </Button>
          </div>
        ) : (
          <div className="row gap-8 wrap tour-actions">
            <label className="tour-select">
              <span className="subtlest">Project</span>
              <select className="input" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project for sample work items">
                {projects.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </label>
            <Button variant="timber" icon={<Rocket />} loading={busy} disabled={!project} onClick={load}>
              {busy ? 'Loading decisions…' : 'Load the sample workspace'}
            </Button>
          </div>
        )}
        {error && (
          <span className="field-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </motion.section>
  );
}

function TourSteps({
  tour,
  siteUrl,
  isAdmin,
  onChanged,
  onReset,
}: {
  tour: TourState;
  siteUrl?: string;
  isAdmin: boolean;
  onChanged: (t: TourState | null) => void;
  onReset?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState<TourStep>();
  const [error, setError] = useState<string>();
  const next = STEPS.find((s) => !tour.steps[s.step]);
  const done = STEPS.filter((s) => tour.steps[s.step]).length;

  const run = async (step: TourStep) => {
    setBusy(step);
    setError(undefined);
    try {
      onChanged(await call('tourStep', { step }));
    } catch (e) {
      setError(message(e, 'That step did not work'));
    } finally {
      setBusy(undefined);
    }
  };

  const dismiss = () => void call('dismissTour').then(onChanged);

  return (
    <motion.section className="tour card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} aria-label="Guided tour">
      <Post mood={next ? 'thinking' : 'happy'} size={88} sign={next ? `${done}/3` : 'DONE'} />
      <div className="stack gap-12 grow">
        <div className="spread">
          <h2 className="h3">{next ? 'Now change Jira and watch' : 'That is Chesterton'}</h2>
          <div className="row gap-4">
            {isAdmin && onReset && (
              <Button variant="subtle" size="sm" icon={<RotateCcw />} onClick={() => setConfirming(true)}>
                Start over
              </Button>
            )}
            <Button variant="subtle" size="sm" iconOnly aria-label="Hide the tour" icon={<X />} onClick={dismiss} />
          </div>
        </div>
        <ol className="tour-steps">
          {STEPS.map(({ step, title, does, expect, icon: Icon }) => {
            const touched = tour.steps[step];
            const current = next?.step === step;
            return (
              <li key={step} className={`tour-step ${touched ? 'is-done' : current ? 'is-current' : ''}`}>
                <span className="tour-dot" aria-hidden>
                  {touched ? <Check size={14} /> : <Icon size={14} />}
                </span>
                <div className="stack gap-4 grow">
                  <span className="h4">{title}</span>
                  <span className="subtle">{does(tour)}</span>
                  <AnimatePresence initial={false}>
                    {touched && (
                      <motion.span className="tour-expect" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                        {expect}{' '}
                        <button className="link-quiet" onClick={() => void openIssue(touched, siteUrl)}>
                          Open {touched}
                        </button>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                {current && (
                  <Button variant="timber" size="sm" loading={busy === step} disabled={!!busy} icon={<ArrowRight />} onClick={() => run(step)}>
                    Do it
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
        {error && (
          <span className="field-error" role="alert">
            {error}
          </span>
        )}
        {!next && <span className="subtle">The weather below has changed, and Chesterton commented on the work items involved. Now put up your own fence, or ask a coding agent to remove the retry loop over MCP and watch it stop (see Chesterton settings → Coding agents).</span>}
      </div>
      {onReset && <StartOver open={confirming} tour={tour} onClose={() => setConfirming(false)} onDone={onReset} />}
    </motion.section>
  );
}

function StartOver({ open, tour, onClose, onDone }: { open: boolean; tour: TourState; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const toast = useToast();
  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const r = await call('resetTour');
      toast(
        r.retiredIssues.length
          ? `Sample removed. You can't delete work items in ${tour.project}, so ${r.retiredIssues.join(', ')} stay, relabelled chesterton-demo-retired. They no longer count.`
          : `Sample removed: ${r.deletedFences.length} fences and ${r.deletedIssues.length} work items.`,
        'info',
      );
      onClose();
      onDone();
    } catch (e) {
      setError(message(e, 'Could not remove the sample workspace'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Start the tour over?"
      subtitle="Removes the sample so you can run the tour again from the beginning."
      footer={
        <>
          <Button variant="subtle" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={busy} onClick={submit}>
            Delete the sample
          </Button>
        </>
      }
    >
      <div className="stack gap-8">
        <span>
          This permanently deletes the work items labelled <code>chesterton-demo</code> in {tour.project} (or, if you can't delete work items there, takes their
          sample labels off), and the sample fences {tour.fences.join(', ')} with their history. Nothing else is touched.
        </span>
        {error && (
          <span className="field-error" role="alert">
            {error}
          </span>
        )}
      </div>
    </Dialog>
  );
}
