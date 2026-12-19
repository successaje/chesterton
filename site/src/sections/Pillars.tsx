import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';
import { AlarmIcon, BrainIcon, ShieldIcon } from '../components/Icons';
import { Reveal } from '../components/Reveal';
import { Post } from '../illustrations/Post';
import { Sky } from '../illustrations/Sky';
import { useStepLoop } from '../lib/useStepLoop';

const ease = [0.22, 1, 0.36, 1] as const;
const pop = {
  initial: { opacity: 0, y: 10, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -6, scale: 0.98 },
  transition: { duration: 0.45, ease },
};

const REMEMBER_STEPS = [1500, 4200];
function RememberDemo() {
  const [ref, step] = useStepLoop<HTMLDivElement>(REMEMBER_STEPS);
  const answered = step === 1;
  return (
    <div ref={ref} className="demo demo-remember" aria-hidden="true">
      <div className="demo-bar">
        <span className="demo-dot" /> Rovo chat · Chesterton agent
      </div>
      <div className="chat-row chat-user">
        <span className="chat-bubble">Why does the payment retry loop exist?</span>
      </div>
      <div className="chat-row chat-agent">
        <motion.div
          className="chat-avatar"
          animate={{ rotate: answered ? 0 : [-3, 3, -3] }}
          transition={answered ? { duration: 0.3 } : { duration: 1.4, repeat: Infinity }}
        >
          <Post size={44} mood={answered ? 'happy' : 'thinking'} />
        </motion.div>
        <AnimatePresence mode="wait">
          {answered ? (
            <motion.div key="a" className="chat-answer" {...pop}>
              <div className="chat-answer-head">
                <span className="mono-tag">FENCE-1</span>
                <span className="lozenge lozenge-standing">Standing</span>
              </div>
              <p className="chat-answer-title">Keep the payment retry loop</p>
              <p className="chat-answer-body">
                Because of <strong>INC-231</strong>: one failed call to the payment provider dropped
                4% of orders. Rejected: a longer timeout. Owner: Payments.
              </p>
            </motion.div>
          ) : (
            <motion.div key="t" className="chat-typing" {...pop}>
              <span />
              <span />
              <span />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const GUARD_STEPS = [1400, 2400, 3800];
function GuardDemo() {
  const [ref, step] = useStepLoop<HTMLDivElement>(GUARD_STEPS);
  return (
    <div ref={ref} className="demo demo-guard" aria-hidden="true">
      <div className="demo-bar">
        <span className="demo-dot" /> SHOP-142
      </div>
      <p className="issue-title">Move user sessions to MongoDB</p>
      <div className="demo-stack">
        <AnimatePresence>
          {step >= 1 && (
            <motion.div key="comment" className="comment-card" {...pop}>
              <div className="comment-head">
                <span className="comment-avatar">
                  <Post size={22} mood="alert" />
                </span>
                <strong>Chesterton</strong>
                <span className="comment-time">just now</span>
              </div>
              <p>
                This may go against <strong>FENCE-2</strong> &ldquo;Postgres is the only store for
                order data&rdquo;. MongoDB was considered and rejected.
              </p>
            </motion.div>
          )}
          {step >= 2 && (
            <motion.div key="merge" className="merge-row" {...pop}>
              <span className="merge-icon">✕</span>
              <span>
                <strong>Merge check</strong> · removes guarded code in <code>src/checkout/**</code>
              </span>
              <span className="merge-badge">Blocked</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const WAKE_STEPS = [2200, 3600];
function WakeDemo() {
  const [ref, step] = useStepLoop<HTMLDivElement>(WAKE_STEPS);
  const broken = step === 1;
  return (
    <div ref={ref} className="demo demo-wake" aria-hidden="true">
      <div className="demo-bar">
        <span className="demo-dot" /> Nightly re-check · 02:00
        <span className="demo-sky">
          <Sky sky={broken ? 'cloudy' : 'clear'} size={34} />
        </span>
      </div>
      <div className="wake-head">
        <p className="issue-title">REST for the mobile API</p>
        <div className="flip">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={broken ? 'r' : 's'}
              className={`lozenge ${broken ? 'lozenge-review' : 'lozenge-standing'}`}
              initial={{ rotateX: -90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              exit={{ rotateX: 90, opacity: 0 }}
              transition={{ duration: 0.35, ease }}
            >
              {broken ? 'Under review' : 'Standing'}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
      <div className={`assumption-row${broken ? ' is-broken' : ''}`}>
        <span className="assumption-mark">{broken ? '✕' : '✓'}</span>
        <span className="assumption-text">Fewer than 3 mobile clients</span>
        <span className="assumption-count">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={broken ? 3 : 2}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -10, opacity: 0 }}
              transition={{ duration: 0.18, ease }}
            >
              {broken ? 3 : 2}
            </motion.span>
          </AnimatePresence>
          <span className="assumption-of">/ 3</span>
        </span>
      </div>
      <div className="assumption-row">
        <span className="assumption-mark">✓</span>
        <span className="assumption-text">Team Mobile still owns the API</span>
        <span className="assumption-tier">Confirmed by a person</span>
      </div>
      <p className="wake-note">
        {broken
          ? 'A condition broke. The decision reopened itself.'
          : 'Every reason and condition still holds.'}
      </p>
    </div>
  );
}

function Pillar({
  icon,
  kicker,
  title,
  body,
  points,
  demo,
  flip,
}: {
  icon: ReactNode;
  kicker: string;
  title: string;
  body: string;
  points: string[];
  demo: ReactNode;
  flip?: boolean;
}) {
  return (
    <div className={`pillar${flip ? ' is-flipped' : ''}`}>
      <Reveal className="pillar-copy">
        <span className="pillar-icon">{icon}</span>
        <p className="pillar-kicker">{kicker}</p>
        <h3 className="pillar-title">{title}</h3>
        <p className="pillar-body">{body}</p>
        <ul className="pillar-points">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Reveal>
      <Reveal className="pillar-demo" delay={0.1}>
        {demo}
      </Reveal>
    </div>
  );
}

export function Pillars() {
  return (
    <section id="how" className="section pillars" aria-labelledby="how-title">
      <div className="container">
        <Reveal className="section-head center">
          <p className="eyebrow">How it works</p>
          <h2 id="how-title" className="h2">
            A decision becomes a fence.
          </h2>
          <p className="lede">
            A fence records what was decided, why, what was rejected, and the assumptions that must
            stay true. Then Chesterton does three things with it.
          </p>
        </Reveal>

        <div className="pillar-list">
          <Pillar
            icon={<BrainIcon size={18} />}
            kicker="Remembers"
            title="Ask why something exists, get the actual reason."
            body="On a work item, in Rovo chat, or from a coding agent. The answer comes with the fence, the incident behind it and the history of the code."
            points={[
              'Jira work item panel',
              'Rovo agent and skill',
              'MCP for Claude Code and Cursor',
            ]}
            demo={<RememberDemo />}
          />
          <Pillar
            flip
            icon={<ShieldIcon size={18} />}
            kicker="Guards"
            title="Speaks up before someone undoes a decision."
            body="It comments on new work that goes against a fence, blocks Bitbucket pull requests that remove guarded code, and tells coding agents to stop."
            points={[
              'Comments on contradicting work',
              'Bitbucket merge check',
              'Overrides need a written reason',
            ]}
            demo={<GuardDemo />}
          />
          <Pillar
            icon={<AlarmIcon size={18} />}
            kicker="Wakes up"
            title="Notices when the reason is gone."
            body="Every night, and on every related Jira change, it re-checks each assumption. A broken condition sends the fence under review. When every reason is gone, it is safe to remove."
            points={[
              'JQL counts, statuses, dates, people',
              'People confirm what Jira can\u2019t see',
              'A daily Decision Weather digest',
            ]}
            demo={<WakeDemo />}
          />
        </div>
      </div>
    </section>
  );
}
