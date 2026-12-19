import { AnimatePresence, motion, useInView, useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Reveal } from '../components/Reveal';
import { compileAssumption, type Check, type Proposal } from '../engine';
import { Post } from '../illustrations/Post';

// Matches the app as installed: Teamwork Graph queries are optional, so ownership goes to a person.
const CONTEXT = { projectKeys: ['SHOP', 'MOB', 'INC', 'OPS'], mentions: [], graph: false };

const EXAMPLES = [
  'Fewer than 3 mobile clients in MOB',
  'PAY-88 is not fixed yet',
  'Until the vendor contract renews on 2027-03-31',
  'Team Payments owns the checkout service',
  'p95 checkout latency stays under 300ms',
  'The platform team has capacity',
  'Lee is still on the team',
];

const TIERS: Record<Proposal['tier'], { label: string; hint: string; cls: string }> = {
  auto: {
    label: 'Checked automatically',
    hint: 'Chesterton evaluates it every night and on related Jira changes.',
    cls: 'tier-auto',
  },
  source: {
    label: 'Needs a data source',
    hint: 'A person confirms it until a source is connected.',
    cls: 'tier-source',
  },
  manual: {
    label: 'Confirmed by a person',
    hint: 'The owner is asked in the Decision Weather digest.',
    cls: 'tier-manual',
  },
};

const ROLES: Record<Proposal['role'], { label: string; body: string; cls: string }> = {
  reason: {
    label: 'Reason',
    body: 'Why the fence exists. When every reason is gone, the fence becomes safe to remove.',
    cls: 'lozenge-safe',
  },
  condition: {
    label: 'Condition',
    body: 'Must stay true for the decision to hold. If it breaks, the fence goes under review.',
    cls: 'lozenge-review',
  },
};

const NEEDS: Record<string, string> = {
  jql: 'the JQL query',
  accountId: 'the person to watch',
  issueKey: 'the work item',
  date: 'the date',
  component: 'the component',
};

const OP_WORDS: Record<string, string> = {
  '<': 'below',
  '<=': 'at most',
  '>': 'above',
  '>=': 'at least',
  '==': 'exactly',
};

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** A plain sentence and a compact code form for a check. */
function describe(check: Check): { plain: string; code: string } {
  switch (check.type) {
    case 'jql_count':
      return {
        plain: `Counts work items ${check.jql ? `matching ${check.jql}` : 'that match a JQL query you write'}. Holds while the count is ${OP_WORDS[check.op] ?? check.op} ${check.value}.`,
        code: `count(jql: "${check.jql || '…'}") ${check.op} ${check.value}`,
      };
    case 'issue_status':
      return {
        plain: `Holds while ${check.issueKey} is ${check.expect === 'open' ? 'still open' : 'done'}.`,
        code: `status(${check.issueKey}) == ${check.expect}`,
      };
    case 'issue_exists':
      return {
        plain: `Holds while ${check.issueKey} still exists.`,
        code: `exists(${check.issueKey})`,
      };
    case 'user_active':
      return {
        plain: `Holds while ${check.displayName ?? 'the person you pick'} is an active user on the site.`,
        code: `active(user: ${check.displayName ? `"${check.displayName}"` : '?'})`,
      };
    case 'date':
      return {
        plain: `Holds while today is ${check.op} ${formatDate(check.date)}.`,
        code: `today ${check.op === 'before' ? '<' : '>'} ${check.date}`,
      };
    case 'graph': {
      const params = Object.entries(check.params)
        .map(([k, v]) => `${k}: "${v}"`)
        .join(', ');
      return {
        plain: `${check.description ?? 'Runs a Teamwork Graph query'}. Runs as the person viewing the fence.`,
        code: `graph.${check.query}(${params}) is ${check.expect === 'non_empty' ? 'not empty' : 'empty'}`,
      };
    }
  }
}

const ease = [0.22, 1, 0.36, 1] as const;
const swap = {
  initial: { opacity: 0, y: 8, filter: 'blur(4px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -6, filter: 'blur(4px)' },
  transition: { duration: 0.32, ease },
};

export function Compiler() {
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const touched = useRef(false);
  const section = useRef<HTMLDivElement>(null);
  const inView = useInView(section, { amount: 0.35, once: true });
  const reduce = useReducedMotion();

  const typeOut = (value: string) => {
    window.clearInterval(timer.current);
    if (reduce) {
      setText(value);
      return;
    }
    let i = 0;
    setTyping(true);
    setText('');
    timer.current = window.setInterval(() => {
      i += 1;
      setText(value.slice(0, i));
      if (i >= value.length) {
        window.clearInterval(timer.current);
        setTyping(false);
      }
    }, 26);
  };

  useEffect(() => {
    if (inView && !touched.current) typeOut(EXAMPLES[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const result = useMemo(() => {
    const trimmed = text.trim();
    if (trimmed.length < 3) return null;
    const t0 = performance.now();
    const proposal = compileAssumption(trimmed, CONTEXT);
    return { proposal, ms: performance.now() - t0 };
  }, [text]);

  // While a chip is typing out, hold the previous result to avoid flicker.
  const [shown, setShown] = useState<typeof result>(null);
  useEffect(() => {
    if (!typing) setShown(result);
  }, [result, typing]);

  const p = shown?.proposal;
  const tier = p ? TIERS[p.tier] : null;
  const role = p ? ROLES[p.role] : null;
  const check = p?.check ? describe(p.check) : null;
  const proxy = p?.proxy ? describe(p.proxy.check) : null;
  const sig = p ? JSON.stringify([p.tier, p.role, p.check, p.needsInput]) : 'empty';
  const mood = !p
    ? 'sleepy'
    : typing
      ? 'thinking'
      : p.tier === 'auto'
        ? 'happy'
        : p.tier === 'source'
          ? 'thinking'
          : 'calm';

  return (
    <section id="compiler" className="section compiler" aria-labelledby="compiler-title">
      <div className="container" ref={section}>
        <Reveal className="section-head center">
          <p className="eyebrow">Try it</p>
          <h2 id="compiler-title" className="h2">
            Plain words become a live check.
          </h2>
          <p className="lede">
            Type an assumption the way you&rsquo;d say it in a meeting. This runs Chesterton&rsquo;s
            real assumption compiler, right here in your browser.
          </p>
        </Reveal>

        <Reveal className="compiler-shell" delay={0.08}>
          <div className="compiler-glow" aria-hidden="true" />
          <div className="compiler-card">
            <div className="compiler-toolbar">
              <span className="compiler-lights" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="compiler-toolbar-title">Assumption compiler</span>
              <span className="compiler-toolbar-meta">
                {shown
                  ? `compiled in ${shown.ms < 0.1 ? '<0.1' : shown.ms.toFixed(1)} ms`
                  : 'src/core/compile.ts'}
              </span>
            </div>

            <div className="compiler-body">
              <div className="compiler-input-wrap">
                <label htmlFor="assumption" className="compiler-label">
                  This decision holds as long as…
                </label>
                <div className="compiler-input-row">
                  <Post size={52} mood={mood} className="compiler-post" />
                  <input
                    id="assumption"
                    className="compiler-input"
                    value={text}
                    placeholder="e.g. fewer than 3 mobile clients in MOB"
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => {
                      touched.current = true;
                      window.clearInterval(timer.current);
                      setTyping(false);
                      setText(e.target.value);
                    }}
                  />
                </div>
                <div className="chips" role="group" aria-label="Example assumptions">
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      className={`chip${text === ex ? ' is-active' : ''}`}
                      onClick={() => {
                        touched.current = true;
                        typeOut(ex);
                      }}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              <div className="compiler-output" aria-live="polite" aria-atomic="true">
                <AnimatePresence mode="wait" initial={false}>
                  {p && tier && role ? (
                    <motion.div key={sig} className="compiler-result" {...swap}>
                      <div className="result-cell result-tier">
                        <p className="result-label">Tier</p>
                        <p className={`tier-badge ${tier.cls}`}>
                          <span className="tier-dot" aria-hidden="true" />
                          {tier.label}
                        </p>
                        <p className="result-text">{p.explanation}.</p>
                        <p className="result-hint">{tier.hint}</p>
                      </div>

                      <div className="result-cell result-role">
                        <p className="result-label">Role</p>
                        <p>
                          <span className={`lozenge ${role.cls}`}>{role.label}</span>
                        </p>
                        <p className="result-text">{role.body}</p>
                      </div>

                      <div className="result-cell result-check">
                        <p className="result-label">Proposed check</p>
                        {check ? (
                          <>
                            <p className="result-text">{check.plain}</p>
                            <pre className="result-code">
                              <code>{check.code}</code>
                            </pre>
                          </>
                        ) : (
                          <>
                            <p className="result-text">
                              No automatic check. A person confirms it every {p.cadenceDays ?? 30}{' '}
                              days, and the reminder shows up in Decision Weather.
                            </p>
                            <pre className="result-code">
                              <code>confirm(every: {p.cadenceDays ?? 30}d)</code>
                            </pre>
                          </>
                        )}
                        {p.needsInput.length > 0 && (
                          <p className="result-needs">
                            <span className="result-needs-dot" aria-hidden="true" />
                            Before saving, fill in{' '}
                            {p.needsInput.map((n) => NEEDS[n] ?? n).join(' and ')}.
                          </p>
                        )}
                        {p.proxy && proxy && (
                          <div className="result-proxy">
                            <p className="result-proxy-title">Measurable stand-in</p>
                            <p className="result-text">{p.proxy.text}.</p>
                            <pre className="result-code">
                              <code>{proxy.code}</code>
                            </pre>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div key="empty" className="compiler-empty" {...swap}>
                      <p>Type an assumption, or pick an example above.</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            <p className="compiler-foot">
              The compiler only proposes. In the app you see the check&rsquo;s result right now,
              against your real Jira data, before you save it.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
