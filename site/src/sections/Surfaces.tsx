import type { ReactNode } from 'react';
import {
  ClockIcon,
  CommentIcon,
  HomeIcon,
  MergeIcon,
  PanelIcon,
  PuzzleIcon,
  SparkIcon,
  TerminalIcon,
} from '../components/Icons';
import { Reveal } from '../components/Reveal';

const SURFACES: Array<{ icon: ReactNode; title: string; body: string; module: string }> = [
  {
    icon: <PanelIcon size={18} />,
    title: 'Jira work item panel',
    body: 'Shows the fences that guard a work item and warns when it goes against one.',
    module: 'jira:issuePanel',
  },
  {
    icon: <HomeIcon size={18} />,
    title: 'Chesterton home',
    body: 'Decision Weather, the fence registry, search and a three-step fence wizard.',
    module: 'jira:globalPage',
  },
  {
    icon: <CommentIcon size={18} />,
    title: 'Comments',
    body: 'Posts on new work that contradicts a fence, and on linked work when a fence wakes up.',
    module: 'trigger',
  },
  {
    icon: <ClockIcon size={18} />,
    title: 'Nightly re-check',
    body: 'Re-evaluates every assumption. Status changes are announced and recorded.',
    module: 'scheduledTrigger',
  },
  {
    icon: <SparkIcon size={18} />,
    title: 'Rovo agent',
    body: '"Why does this exist?", "Does my plan go against anything?", "Record what we just decided."',
    module: 'rovo:agent',
  },
  {
    icon: <PuzzleIcon size={18} />,
    title: 'Rovo skill',
    body: 'Lets any Rovo agent check fences before it suggests a change.',
    module: 'rovo:skill',
  },
  {
    icon: <TerminalIcon size={18} />,
    title: 'MCP for coding agents',
    body: 'Gives Claude Code, Cursor and others the why and check-diff tools.',
    module: 'rovo:mcp',
  },
  {
    icon: <MergeIcon size={18} />,
    title: 'Bitbucket merge check',
    body: 'Blocks or warns on pull requests that touch guarded code. Reads fences from the target branch.',
    module: 'bitbucket:mergeCheck',
  },
];

export function Surfaces() {
  return (
    <section id="features" className="section surfaces" aria-labelledby="features-title">
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow">Where it shows up</p>
          <h2 id="features-title" className="h2">
            Wherever the decision could be undone.
          </h2>
          <p className="lede">
            Everything runs on Atlassian: Forge functions, Forge SQL and KVS. Chesterton sends no
            data to servers outside your Atlassian site.
          </p>
        </Reveal>
        <ul className="surface-grid">
          {SURFACES.map((s, i) => (
            <Reveal as="li" key={s.title} delay={(i % 4) * 0.05} className="surface-card card">
              <span className="surface-icon">{s.icon}</span>
              <h3 className="surface-title">{s.title}</h3>
              <p className="surface-body">{s.body}</p>
              <code className="surface-module">{s.module}</code>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
