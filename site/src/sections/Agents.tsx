import { useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from '../components/Icons';
import { Reveal } from '../components/Reveal';
import { MCP_DOCS } from '../lib/links';

type Line = { kind: 'cmd' | 'agent' | 'tool' | 'stop' | 'dim' | 'ok' | 'gap'; text: string };

const SCRIPT: Line[] = [
  { kind: 'cmd', text: 'claude "simplify the checkout module"' },
  { kind: 'gap', text: '' },
  { kind: 'agent', text: 'Reading src/checkout/payment.ts' },
  { kind: 'agent', text: 'Drafting a change: inline the request, drop withRetry()' },
  { kind: 'tool', text: 'chesterton-check-diff  (Atlassian MCP · Chesterton)' },
  { kind: 'dim', text: '- return withRetry(() => provider.charge(order))' },
  { kind: 'gap', text: '' },
  {
    kind: 'stop',
    text: 'STOP: Removing "withRetry" in src/checkout/payment.ts breaks FENCE-1 "Keep the payment retry loop". Why the fence exists: INC-231, a single failed call to the payment provider dropped 4% of orders.',
  },
  { kind: 'gap', text: '' },
  { kind: 'ok', text: "I've left the retry in place and simplified the rest." },
];

const PREFIX: Record<Line['kind'], string> = {
  cmd: '$ ',
  agent: '● ',
  tool: '● ',
  stop: '',
  dim: '  ',
  ok: '● ',
  gap: '',
};

export function Agents() {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { amount: 0.5, once: true });
  const reduce = useReducedMotion();
  const total = SCRIPT.reduce((n, l) => n + l.text.length + 1, 0);
  const [chars, setChars] = useState(0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setChars(total);
      return;
    }
    let n = 0;
    let id = 0;
    const tick = () => {
      // Type commands slowly, stream tool output quickly, pause between lines.
      let consumed = 0;
      let lineIndex = 0;
      for (; lineIndex < SCRIPT.length; lineIndex++) {
        const len = SCRIPT[lineIndex]!.text.length + 1;
        if (n < consumed + len) break;
        consumed += len;
      }
      const line = SCRIPT[lineIndex];
      const atLineEnd = line ? n === consumed + line.text.length : false;
      const step = !line ? 1 : line.kind === 'cmd' ? 1 : line.kind === 'stop' ? 5 : 6;
      n = Math.min(total, n + step);
      setChars(n);
      if (n < total)
        id = window.setTimeout(
          tick,
          atLineEnd ? (line?.kind === 'cmd' ? 650 : 260) : line?.kind === 'cmd' ? 40 : 12,
        );
    };
    id = window.setTimeout(tick, 400);
    return () => window.clearTimeout(id);
  }, [inView, reduce, total]);

  let left = chars;
  const done = chars >= total;

  return (
    <section id="agents" className="section agents" aria-labelledby="agents-title">
      <div className="container agents-grid">
        <Reveal className="agents-copy">
          <p className="eyebrow">For coding agents</p>
          <h2 id="agents-title" className="h2">
            Agents check before they cut.
          </h2>
          <p className="lede">
            Asked to tidy up, an agent will happily remove the loop that fixed last year&rsquo;s
            outage. Chesterton gives Claude Code, Cursor and other MCP clients its tools, including{' '}
            <code>chesterton-why</code> to ask about code and <code>chesterton-check-diff</code> to
            check a change before it is made.
          </p>
          <ul className="agents-points">
            <li>Served through Atlassian&rsquo;s MCP endpoint. No extra service to run.</li>
            <li>Off by default. An admin picks which tools to expose.</li>
            <li>One line in your agent rules: if it says STOP, show me the fence.</li>
          </ul>
          <a className="text-link" href={MCP_DOCS} target="_blank" rel="noreferrer">
            Set up MCP <ArrowUpRight size={14} />
          </a>
        </Reveal>

        <Reveal delay={0.08}>
          <div
            ref={box}
            className="terminal"
            role="img"
            aria-label="A terminal: a coding agent calls chesterton-check-diff before removing withRetry, gets STOP because it breaks FENCE-1, and keeps the retry loop."
          >
            <div className="terminal-bar" aria-hidden="true">
              <span className="browser-lights">
                <i />
                <i />
                <i />
              </span>
              <span className="terminal-title">~/shop · claude</span>
            </div>
            <pre className="terminal-body" aria-hidden="true">
              {SCRIPT.map((line, i) => {
                if (left <= 0) return null;
                const shown = line.text.slice(0, Math.max(0, left));
                const typingHere = left <= line.text.length && !done;
                left -= line.text.length + 1;
                return (
                  <span key={i} className={`t-line t-${line.kind}`}>
                    {PREFIX[line.kind] && <span className="t-prefix">{PREFIX[line.kind]}</span>}
                    {shown}
                    {typingHere && <span className="t-caret" />}
                    {line.kind !== 'stop' && '\n'}
                  </span>
                );
              })}
              {done && (
                <span className="t-line t-cmd">
                  <span className="t-prefix">$ </span>
                  <span className="t-caret is-blink" />
                </span>
              )}
            </pre>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
