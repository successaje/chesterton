import { motion } from 'motion/react';
import { Bot, Check, Copy, Download, FileJson, MessageSquare, Rocket, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { ApiFailure, call, type Context } from '../api/client';
import type { DemoResult, Settings as SettingsType } from '../api/types';
import { Button, Field, Skeleton, Toggle, useToast } from '../components/ui';
import { Logo } from '../illustrations/Logo';
import { Post } from '../illustrations/Post';
import { useAsync } from '../lib/useAsync';

export function Settings({ ctx }: { ctx: Context }) {
  const toast = useToast();
  const state = useAsync(() => call('getSettings'));
  const save = async (patch: Partial<SettingsType>) => {
    state.setData((s) => ({ ...s!, ...patch }));
    try {
      state.setData(await call('saveSettings', patch));
      toast('Saved', 'info');
    } catch {
      toast('Could not save settings', 'error');
      void state.reload();
    }
  };
  const s = state.data;

  return (
    <div className="settings">
      <header className="row gap-12">
        <Logo size={32} />
        <div className="stack gap-4">
          <h1 className="h1">Chesterton settings</h1>
          <span className="subtle">How Chesterton speaks up in Jira, plus tools to try it and to connect your code.</span>
        </div>
      </header>

      <section className="card card-pad stack gap-16">
        <h2 className="h3 row gap-4">
          <MessageSquare size={18} /> Comments in Jira
        </h2>
        {!s ? (
          <Skeleton height={96} />
        ) : (
          <>
            <SettingRow title="Warn on new work items" detail="When a new work item looks like it goes against a fence, Chesterton comments with the decision and its reason." checked={s.commentOnContradiction} onChange={(v) => save({ commentOnContradiction: v })} />
            <SettingRow title="Announce when a fence wakes up" detail="When a fence goes under review or becomes safe to remove, Chesterton comments on the work items linked to it." checked={s.commentOnStatusChange} onChange={(v) => save({ commentOnStatusChange: v })} />
            <SettingRow title="Offer fences for closed incidents" detail="When an incident is closed with a linked fix, Chesterton comments once and drafts a fence for the fix in its panel. Nothing is created until someone reviews it." checked={s.suggestFromIncidents} onChange={(v) => save({ suggestFromIncidents: v })} />
            <div className="stack gap-8">
              <div className="spread">
                <span className="h4 row gap-4">
                  <SlidersHorizontal size={16} /> How sure before commenting
                </span>
                <span className="mono">{Math.round(s.contradictionThreshold * 100)}%</span>
              </div>
              <input type="range" min={30} max={100} step={5} value={Math.round(s.contradictionThreshold * 100)} onChange={(e) => state.setData({ ...s, contradictionThreshold: Number(e.target.value) / 100 })} onMouseUp={() => save({ contradictionThreshold: s.contradictionThreshold })} onKeyUp={() => save({ contradictionThreshold: s.contradictionThreshold })} className="range" aria-label="Comment threshold" />
              <span className="body-sm subtlest">Mentions of a rejected option score at least 60%. Lower values also comment on looser topic overlaps. The issue panel always shows every match.</span>
            </div>
          </>
        )}
      </section>

      <DemoCard />
      <ExportCard />
      <AgentsCard appId={ctx.appId} />
    </div>
  );
}

function SettingRow({ title, detail, checked, onChange }: { title: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row-top gap-16">
      <div className="grow stack gap-4">
        <span className="h4">{title}</span>
        <span className="body-sm subtle">{detail}</span>
      </div>
      <Toggle checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

function DemoCard() {
  const [project, setProject] = useState('');
  const [error, setError] = useState<string>();
  const existing = useAsync(() => call('setup'));
  const [removing, setRemoving] = useState(false);
  const [removed, setRemoved] = useState<string>();
  const remove = async () => {
    setRemoving(true);
    setError(undefined);
    try {
      const r = await call('resetTour');
      setRemoved(
        `Removed ${r.deletedFences.length} sample fences and ${r.deletedIssues.length} work items.${r.retiredIssues.length ? ` ${r.retiredIssues.join(', ')} could not be deleted, so their sample labels were taken off.` : ''}`,
      );
      existing.setData({ ...existing.data!, tour: null });
      setResult(undefined);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.error.message : 'Could not remove the sample');
    } finally {
      setRemoving(false);
    }
  };
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DemoResult>();
  const run = async () => {
    setBusy(true);
    setError(undefined);
    try {
      setResult(await call('seedDemo', { projectKey: project.trim().toUpperCase() }));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.error.message : 'Could not create the demo');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card card-pad stack gap-16 demo-card">
      <div className="row-top gap-16">
        <Post mood={result ? 'happy' : 'calm'} size={72} sign={result ? 'READY' : 'DEMO'} />
        <div className="stack gap-4 grow">
          <h2 className="h3 row gap-4">
            <Rocket size={18} /> Try Chesterton in one minute
          </h2>
          <span className="subtle">Creates four sample work items in a project you choose and five fences that point at them, so you can watch a fence wake up for real.</span>
          {removed && <span className="subtle">{removed}</span>}
        </div>
      </div>
      {existing.data?.tour && !result ? (
        <div className="row gap-8 wrap">
          <span className="subtle grow">
            The sample is loaded in {existing.data.tour.project} ({existing.data.tour.fences.join(', ')}). Removing it deletes its <code>chesterton-demo</code> work items and sample fences, so the tour can start again.
          </span>
          <Button variant="danger" loading={removing} onClick={remove}>
            Remove the sample
          </Button>
          {error && (
            <span className="field-error" role="alert">
              {error}
            </span>
          )}
        </div>
      ) : !result ? (
        <div className="row-top gap-8">
          <div className="grow">
            <Field label="Project key" error={error} help="Use a test project. Work items are labelled chesterton-demo.">
              {(p) => <input className="input mono" {...p} placeholder="SHOP" value={project} onChange={(e) => setProject(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && project && run()} />}
            </Field>
          </div>
          <Button variant="timber" loading={busy} disabled={!project.trim()} onClick={run} style={{ marginTop: 20 }}>
            Create demo
          </Button>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="stack gap-8">
          <span className="h4">
            Created {result.fences.join(', ')}. Now try this:
          </span>
          <ol className="try-list">
            {result.tryThis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </motion.div>
      )}
    </section>
  );
}

function ExportCard() {
  const toast = useToast();
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const file = await call('exportForRepository', { repository: repo.trim() || undefined });
      const blob = new Blob([JSON.stringify(file, null, 2) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: 'fences.json' });
      a.click();
      URL.revokeObjectURL(url);
      toast('Downloaded fences.json. Commit it to .chesterton/ in the repository.');
    } catch {
      toast('Could not export', 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card card-pad stack gap-16">
      <h2 className="h3 row gap-4">
        <FileJson size={18} /> Fences as code
      </h2>
      <span className="subtle">
        Export the guards for a repository as <code className="mono">.chesterton/fences.json</code>. The Chesterton merge check for Bitbucket reads it and blocks or warns on pull requests, and the decision travels with the code.
      </span>
      <div className="row-top gap-8">
        <div className="grow">
          <Field label="Repository (optional)" help="Leave empty to include fences that apply to every repository.">
            {(p) => <input className="input mono" {...p} placeholder="acme/checkout" value={repo} onChange={(e) => setRepo(e.target.value)} />}
          </Field>
        </div>
        <Button icon={<Download />} loading={busy} onClick={download} style={{ marginTop: 20 }}>
          Export
        </Button>
      </div>
    </section>
  );
}

function AgentsCard({ appId }: { appId?: string }) {
  const [copied, setCopied] = useState(false);
  const config = JSON.stringify({ mcpServers: { chesterton: { type: 'http', url: `https://mcp.atlassian.com/forge/${appId ?? '<your-app-id>'}` } } }, null, 2);
  return (
    <section className="card card-pad stack gap-12">
      <h2 className="h3 row gap-4">
        <Bot size={18} /> Coding agents
      </h2>
      <span className="subtle">
        Once an admin turns on <strong>Expose tools via external MCP endpoint</strong> for Chesterton (Atlassian Administration → Connected apps), Claude Code, Cursor and other agents can ask <em>why does this exist?</em> and check a diff before they change guarded code. Each person signs in with their own Atlassian account.
      </span>
      <pre className="code-block">
        <code>{config}</code>
        <Button
          size="sm"
          variant="subtle"
          icon={copied ? <Check /> : <Copy />}
          className="code-copy"
          onClick={() => void navigator.clipboard.writeText(config).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1600)))}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </pre>
      <span className="body-sm subtlest">Add this to your agent's MCP settings. docs/mcp.md in the Chesterton repository has a ready-made skill that tells agents when to check.</span>
    </section>
  );
}
