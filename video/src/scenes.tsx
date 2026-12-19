import type { ReactNode } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Backdrop, Badge, C, Crop, EASE, FONT, Header, Logo, MacBook, Mark, MONO, Page, Pop, Tag, Typed, at, useCamera, useRamp, useSpringAt } from './kit';
import { Post } from './Post';

export interface SceneProps {
  dur: number;
}

const POST_VARS = { ['--timber-200' as string]: C.t200, ['--timber-400' as string]: C.t400, ['--timber-500' as string]: C.t500, ['--timber-900' as string]: C.t900 };

// 1 ── Cold open ───────────────────────────────────────────────────────────
export function ColdOpen({ dur }: SceneProps) {
  const f = useCurrentFrame();
  const line1 = "Don't take a fence down";
  const line2 = 'until you know why it was put up.';
  const posts = [0, 1, 2].map((i) => useSpringAt(at(dur, 0.42) + i * 5, 12));
  const rail = useRamp(at(dur, 0.5), 18);
  const attrib = useRamp(at(dur, 0.6), 20);
  const zoom = interpolate(f, [0, dur], [1, 1.06]);
  return (
    <AbsoluteFill>
      <Backdrop dark />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', transform: `scale(${zoom})`, fontFamily: FONT }}>
        <svg width="260" height="170" viewBox="0 0 260 170" style={{ marginBottom: 46, overflow: 'visible' }}>
          {[40, 112, 184].map((x, i) => (
            <g key={x} transform={`translate(${x} ${150 - 130 * posts[i]!}) scale(1 ${posts[i]})`} style={{ transformOrigin: `${x}px 150px` }}>
              <path d={`M0 30 18 6 36 30 V130 H0Z`} fill={i === 1 ? C.t400 : C.t500} />
            </g>
          ))}
          <rect x={20} y={78} width={220 * rail} height={12} rx={6} fill={C.t200} />
          <rect x={20} y={112} width={220 * rail} height={12} rx={6} fill={C.t200} opacity={0.7} />
        </svg>
        <div style={{ fontSize: 76, fontWeight: 700, color: '#fff', letterSpacing: -2, textAlign: 'center', lineHeight: 1.12 }}>
          <Typed text={line1} from={8} cps={26} cursor={false} />
          <br />
          <span style={{ color: C.t200 }}>
            <Typed text={line2} from={8 + Math.ceil((line1.length / 26) * 30) + 6} cps={30} cursor={false} />
          </span>
        </div>
        <div style={{ marginTop: 34, fontSize: 26, color: 'rgba(255,255,255,0.55)', opacity: attrib, letterSpacing: 0.5 }}>Chesterton's fence · G. K. Chesterton, 1929</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// 2 ── The problem ─────────────────────────────────────────────────────────
function Beat({ from, month, title, tone, children }: { from: number; month: string; title: string; tone: 'red' | 'green' | 'grey'; children?: ReactNode }) {
  const s = useSpringAt(from, 15);
  const col = tone === 'red' ? C.red : tone === 'green' ? C.green : C.muted;
  const bg = tone === 'red' ? C.redBg : tone === 'green' ? C.greenBg : C.bgSoft;
  return (
    <div style={{ width: 380, opacity: s, transform: `translateY(${(1 - s) * 40}px)`, fontFamily: FONT }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 26 }}>
        <div style={{ width: 30, height: 30, borderRadius: 30, background: bg, border: `3px solid ${col}`, boxShadow: `0 0 0 ${8 * s}px ${col}14` }} />
      </div>
      <div style={{ background: '#fff', borderRadius: 18, padding: '22px 24px', boxShadow: '0 24px 50px -28px rgba(40,25,10,0.45)', border: `1px solid ${C.line}`, minHeight: 150 }}>
        <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: 1.4, color: col }}>{month}</div>
        <div style={{ marginTop: 8, fontSize: 27, fontWeight: 650, color: C.ink, lineHeight: 1.25 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

export function Problem({ dur }: SceneProps) {
  const f = useCurrentFrame();
  const b = [0.04, 0.2, 0.42, 0.62].map((p) => at(dur, p));
  const line = useRamp(b[0]!, at(dur, 0.6), EASE);
  const strike = useRamp(b[2]! + 22, 16);
  const end = useRamp(at(dur, 0.78), 20);
  const shake = f > b[3]! && f < b[3]! + 12 ? Math.sin(f * 2.4) * 6 : 0;
  return (
    <AbsoluteFill>
      <Backdrop tint="#fde7df" />
      <Header n="1" label="Every team has one" title="The fix that got removed" />
      <AbsoluteFill style={{ top: 250, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 1700 }}>
          <div style={{ position: 'absolute', top: 14, left: 190, height: 3, width: 1320 * line, background: `linear-gradient(90deg, ${C.red}, ${C.green}, ${C.muted}, ${C.red})`, opacity: 0.35, borderRadius: 3 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', transform: `translateX(${shake}px)` }}>
            <Beat from={b[0]!} month="MARCH" title="A payment timeout drops 4% of orders" tone="red" />
            <Beat from={b[1]!} month="MARCH" title="Someone adds a retry loop" tone="green">
              <code style={{ display: 'block', marginTop: 12, fontFamily: MONO, fontSize: 19, color: C.green }}>+ withRetry(() =&gt; charge(req))</code>
            </Beat>
            <Beat from={b[2]!} month="JUNE" title={'A tidy-up: "remove the redundant retry"'} tone="grey">
              <code style={{ display: 'block', marginTop: 12, fontFamily: MONO, fontSize: 19, color: C.red, textDecoration: strike > 0.5 ? 'line-through' : 'none', background: `rgba(201,55,44,${0.1 * strike})`, borderRadius: 6, padding: '2px 4px' }}>- withRetry(() =&gt; charge(req))</code>
            </Beat>
            <Beat from={b[3]!} month="JUNE" title="The outage comes back" tone="red" />
          </div>
        </div>
        <div style={{ marginTop: 90, fontFamily: FONT, fontSize: 44, fontWeight: 700, color: C.ink, letterSpacing: -1, opacity: end, transform: `translateY(${(1 - end) * 16}px)` }}>
          The decision existed. <span style={{ color: C.t600 }}>Its memory didn't.</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// 3 ── Meet Chesterton ─────────────────────────────────────────────────────
function Pillar({ from, icon, title, body }: { from: number; icon: ReactNode; title: string; body: string }) {
  const s = useSpringAt(from, 16);
  return (
    <div style={{ width: 430, padding: '30px 32px', borderRadius: 22, background: '#fff', border: `1px solid ${C.line}`, boxShadow: '0 30px 60px -36px rgba(40,25,10,0.5)', opacity: s, transform: `translateY(${(1 - s) * 50}px)`, fontFamily: FONT }}>
      <div style={{ width: 58, height: 58, borderRadius: 16, background: C.t50, border: `1px solid ${C.t200}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }}>{icon}</div>
      <div style={{ marginTop: 20, fontSize: 34, fontWeight: 700, color: C.ink, letterSpacing: -0.6 }}>{title}</div>
      <div style={{ marginTop: 10, fontSize: 23, lineHeight: 1.4, color: C.muted }}>{body}</div>
    </div>
  );
}

export function Meet({ dur }: SceneProps) {
  const logo = useSpringAt(4, 13);
  const word = useRamp(10, 20);
  const tag = useRamp(18, 20);
  const up = useRamp(at(dur, 0.22), 26);
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={{ alignItems: 'center', fontFamily: FONT, top: interpolate(up, [0, 1], [330, 110]) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
          <div style={{ transform: `scale(${0.6 + 0.4 * logo}) rotate(${(1 - logo) * -12}deg)`, opacity: logo }}>
            <Mark size={interpolate(up, [0, 1], [140, 96])} glow />
          </div>
          <div>
            <div style={{ fontSize: interpolate(up, [0, 1], [110, 76]), fontWeight: 750, letterSpacing: -3, color: C.ink, opacity: word, transform: `translateX(${(1 - word) * -20}px)` }}>Chesterton</div>
            <div style={{ fontSize: interpolate(up, [0, 1], [34, 26]), color: C.t700, fontWeight: 600, opacity: tag }}>Every fence has a reason.</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 34, marginTop: 90 }}>
          <Pillar from={at(dur, 0.3)} icon="🧠" title="Remember" body="Decisions with their reasons, the options you rejected, and what has to stay true." />
          <Pillar from={at(dur, 0.42)} icon="🚧" title="Guard" body="Warnings in Jira, merge checks in Bitbucket, and answers for coding agents." />
          <Pillar from={at(dur, 0.56)} icon="⏰" title="Wake up" body="Re-checked every night. When a reason is gone, the decision reopens itself." />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

// 4 ── Put up a fence ──────────────────────────────────────────────────────
export function PutUp({ dur }: SceneProps) {
  const f = useCurrentFrame();
  const swap = at(dur, 0.2);
  const typeStart = at(dur, 0.42);
  const frames = 8;
  const typeLen = at(dur, 0.2);
  const idx = Math.max(0, Math.min(frames - 1, Math.floor(((f - typeStart) / typeLen) * (frames - 1)) + 1));
  const typing = f >= typeStart;
  const cam = useCamera([
    { at: 0, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.12), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.2), u: 0.82, v: 0.2, s: 1.35 },
    { at: at(dur, 0.32), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.42), u: 0.5, v: 0.56, s: 1.55 },
    { at: at(dur, 0.66), u: 0.5, v: 0.6, s: 1.55 },
    { at: at(dur, 0.76), u: 0.5, v: 0.68, s: 1.9 },
    { at: dur, u: 0.5, v: 0.68, s: 1.95 },
  ]);
  const fade = interpolate(f, [swap - 8, swap + 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <Backdrop />
      <Header n="2" label="Remember" title="Plain words become a live check" out={at(dur, 0.38)} />
      <MacBook url="chesterton-judge.atlassian.net/jira/apps/chesterton" cam={cam} y={60} scale={0.92}>
        <Page src="real/jira-home.jpg" fit="cover" />
        <Page src="shots/wizard-empty.png" fit="cover" opacity={fade * (typing ? 0 : 1)} />
        {typing ? <Page src={`shots/type-${String(idx).padStart(2, '0')}.png`} fit="cover" /> : null}
      </MacBook>
      <Tag from={at(dur, 0.7)} x={1500} y={300} color={C.green} bg={C.greenBg}>
        ✓ Checked against Jira before you save
      </Tag>
    </AbsoluteFill>
  );
}

// 5 ── Guard in Jira ───────────────────────────────────────────────────────
export function Guard({ dur }: SceneProps) {
  const cam = useCamera([
    { at: 0, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.14), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.3), u: 0.47, v: 0.5, s: 1.6 },
    { at: at(dur, 0.5), u: 0.47, v: 0.62, s: 1.6 },
    { at: at(dur, 0.6), u: 0.47, v: 0.85, s: 1.8 },
    { at: at(dur, 0.7), u: 0.5, v: 0.5, s: 1 },
    { at: dur, u: 0.5, v: 0.5, s: 1 },
  ]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Header n="3" label="Guard · Jira" title="It speaks up before anyone writes code" out={at(dur, 0.22)} />
      <MacBook url="chesterton-judge.atlassian.net/browse/SHOP-12" cam={cam} y={60} scale={0.92}>
        <Page src="real/jira-workitem.jpg" fit="cover" />
      </MacBook>
      <Pop from={at(dur, 0.72)} x={960} y={600} style={{ padding: 0 }}>
        <Crop src="shots/panel-override.png" size={[2000, 1520]} x={360} y={16} w={1280} h={588} width={900} />
      </Pop>
      <Tag from={at(dur, 0.78)} x={960} y={925}>
        Overrides need a reason, and go on the fence's record
      </Tag>
    </AbsoluteFill>
  );
}

// 6 ── Wake up ─────────────────────────────────────────────────────────────
function Chip({ label, from, fresh }: { label: string; from: number; fresh?: boolean }) {
  const s = useSpringAt(from, 12);
  return (
    <div style={{ padding: '10px 20px', borderRadius: 999, background: fresh ? C.amberBg : C.bgSoft, color: fresh ? C.amber : C.ink, border: `1px solid ${fresh ? C.amber + '55' : C.line}`, fontSize: 24, fontWeight: 600, opacity: s, transform: `scale(${0.6 + 0.4 * s}) translateY(${(1 - s) * -40}px)` }}>
      📱 {label}
    </div>
  );
}

function Status({ flipAt, from, to }: { flipAt: number; from: [string, string, string]; to: [string, string, string] }) {
  const f = useCurrentFrame();
  const k = useRamp(flipAt, 10);
  const [label, col, bg] = f < flipAt + 5 ? from : to;
  return (
    <span style={{ display: 'inline-block', padding: '6px 14px', borderRadius: 8, background: bg, color: col, fontSize: 19, fontWeight: 750, letterSpacing: 1.2, transform: `scale(${1 + Math.sin(k * Math.PI) * 0.18})` }}>{label}</span>
  );
}

export function WakeUp({ dur }: SceneProps) {
  const f = useCurrentFrame();
  const third = at(dur, 0.12);
  const flip = at(dur, 0.18);
  const toWeather = at(dur, 0.36);
  const card = useSpringAt(4, 16);
  const cardOut = useRamp(toWeather, 16);
  const count = f < third + 4 ? 2 : 3;
  const cam = useCamera([
    { at: toWeather, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.46), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.56), u: 0.42, v: 0.18, s: 1.55 },
    { at: at(dur, 0.66), u: 0.42, v: 0.18, s: 1.55 },
    { at: at(dur, 0.76), u: 0.5, v: 0.5, s: 1 },
    { at: dur, u: 0.5, v: 0.5, s: 1 },
  ]);
  const csvFlip = at(dur, 0.8);
  return (
    <AbsoluteFill>
      <Backdrop tint="#fff2cc" />
      <Header n="4" label="Wake up" title="Decisions reopen themselves" out={at(dur, 0.42)} />
      {/* The assumption breaking */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', fontFamily: FONT, opacity: 1 - cardOut, transform: `scale(${1 - cardOut * 0.1})` }}>
        <div style={{ display: 'flex', gap: 60, alignItems: 'center', opacity: card, transform: `translateY(${(1 - card) * 40}px)` }}>
          <div style={{ width: 640, padding: 34, borderRadius: 24, background: '#fff', boxShadow: '0 40px 80px -40px rgba(40,25,10,0.5)', border: `1px solid ${C.line}` }}>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: 1.3, color: C.subtle }}>WHAT MUST STAY TRUE</div>
            <div style={{ marginTop: 12, fontSize: 34, fontWeight: 700, color: C.ink }}>Fewer than 3 mobile clients</div>
            <div style={{ display: 'flex', gap: 12, marginTop: 26, flexWrap: 'wrap' }}>
              <Chip label="iOS app" from={6} />
              <Chip label="Android app" from={10} />
              <Chip label="Wear OS app" from={third} fresh />
            </div>
            <div style={{ marginTop: 28, fontFamily: MONO, fontSize: 24, color: count < 3 ? C.green : C.amber, fontWeight: 600 }}>
              count(project = MOB) = {count} {count < 3 ? '✓ holds' : '✗ broken'}
            </div>
          </div>
          <div style={{ fontSize: 60, color: C.t400 }}>→</div>
          <div style={{ width: 520, padding: 34, borderRadius: 24, background: '#fff', boxShadow: '0 40px 80px -40px rgba(40,25,10,0.5)', border: `1px solid ${C.line}`, borderLeft: `6px solid ${f < flip ? C.green : C.t500}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: MONO, fontSize: 20, color: C.muted, fontWeight: 600 }}>FENCE-3</span>
              <Status flipAt={flip} from={['STANDING', C.green, C.greenBg]} to={['UNDER REVIEW', C.amber, C.amberBg]} />
            </div>
            <div style={{ marginTop: 16, fontSize: 34, fontWeight: 700, color: C.ink }}>REST for the mobile API</div>
            <div style={{ marginTop: 10, fontSize: 22, color: C.muted, lineHeight: 1.4 }}>GraphQL would add a gateway that two clients didn't justify.</div>
          </div>
        </div>
      </AbsoluteFill>
      {/* Decision Weather */}
      {f >= toWeather - 2 ? (
        <MacBook url="chesterton-judge.atlassian.net/jira/apps/chesterton" cam={cam} y={60} scale={0.92} enter={toWeather}>
          <Page src="shots/home-weather.png" fit="cover" />
        </MacBook>
      ) : null}
      {f >= csvFlip - 10 ? (
        <Pop from={csvFlip - 10} x={960} y={600} style={{ width: 760, padding: 34, borderLeft: `6px solid ${C.teal}`, fontFamily: FONT }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontFamily: MONO, fontSize: 20, color: C.muted, fontWeight: 600 }}>FENCE-4</span>
            <Status flipAt={csvFlip + 8} from={['STANDING', C.green, C.greenBg]} to={['SAFE TO REMOVE', C.teal, C.tealBg]} />
          </div>
          <div style={{ marginTop: 16, fontSize: 34, fontWeight: 700, color: C.ink }}>Keep the 2am CSV export</div>
          <div style={{ marginTop: 10, fontSize: 22, color: C.muted, lineHeight: 1.4 }}>Finance moved off the file. Every reason is gone, so the owner decides when it comes down.</div>
        </Pop>
      ) : null}
    </AbsoluteFill>
  );
}

// 7 ── Fences from incidents ───────────────────────────────────────────────
export function Incidents({ dur }: SceneProps) {
  const f = useCurrentFrame();
  const swap = at(dur, 0.55);
  const cam = useCamera([
    { at: 0, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.12), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.3), u: 0.47, v: 0.62, s: 1.65 },
    { at: at(dur, 0.48), u: 0.47, v: 0.7, s: 1.75 },
    { at: swap, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.72), u: 0.5, v: 0.5, s: 1 },
    { at: dur, u: 0.5, v: 0.5, s: 1.18 },
  ]);
  const fade = interpolate(f, [swap - 6, swap + 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <Backdrop tint="#f3e8ff" />
      <Header n="5" label="Less typing" title="Closed incidents draft their own fence" out={at(dur, 0.2)} />
      <MacBook url="chesterton-judge.atlassian.net/browse/SHOP-14" cam={cam} y={60} scale={0.92}>
        <Page src="real/jira-incident.jpg" fit="cover" />
        <Page src="real/jira-incident-draft.jpg" fit="cover" opacity={fade} />
      </MacBook>
      <Tag from={swap + 14} x={960} y={1030} color="#6e4bb8" bg="#f3edff">
        Filled in from the incident and its fix
      </Tag>
    </AbsoluteFill>
  );
}

// 8 ── Coding agents over MCP ──────────────────────────────────────────────
function TLine({ from, children, color = '#e9e4dc', indent = 0 }: { from: number; children: ReactNode; color?: string; indent?: number }) {
  const s = useRamp(from, 8);
  return <div style={{ opacity: s, transform: `translateY(${(1 - s) * 6}px)`, color, paddingLeft: indent, whiteSpace: 'pre-wrap' }}>{children}</div>;
}

export function Agents({ dur }: SceneProps) {
  const prompt = 'Remove the redundant retry wrapper in src/checkout/payment.ts. Before changing anything, check whether a team decision guards this code.';
  const t1 = at(dur, 0.3);
  const t2 = at(dur, 0.4);
  const t3 = at(dur, 0.55);
  const win = useSpringAt(4, 18);
  const f = useCurrentFrame();
  const scroll = interpolate(f, [t3, t3 + 40], [0, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE });
  return (
    <AbsoluteFill>
      <Backdrop dark />
      <Header n="6" label="Guard · coding agents" title="Agents ask why before they delete" dark />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', top: 120 }}>
        <div style={{ width: 1460, height: 760, borderRadius: 18, background: '#1b1815', boxShadow: '0 60px 120px -30px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08)', overflow: 'hidden', opacity: win, transform: `translateY(${(1 - win) * 60}px) scale(${0.96 + 0.04 * win})` }}>
          <div style={{ height: 46, background: '#24201c', display: 'flex', alignItems: 'center', padding: '0 18px', gap: 8, fontFamily: FONT, color: 'rgba(255,255,255,0.5)', fontSize: 16 }}>
            {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
              <div key={c} style={{ width: 12, height: 12, borderRadius: 12, background: c }} />
            ))}
            <div style={{ flex: 1, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Logo brand="claude" size={18} /> claude · shop
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(255,255,255,0.6)' }}>
              <Logo brand="mcp" size={16} color="#fff" /> chesterton · MCP
            </div>
          </div>
          <div style={{ height: 714, overflow: 'hidden' }}>
          <div style={{ padding: '30px 40px', fontFamily: MONO, fontSize: 23, lineHeight: 1.55, transform: `translateY(${scroll}px)` }}>
            <TLine from={8} color={C.t200}>
              {'> '}
              <Typed text={prompt} from={10} cps={60} style={{ color: '#fff' }} />
            </TLine>
            <div style={{ height: 18 }} />
            <TLine from={t1} color="#8fb4ff">
              ⏺ chesterton · chesterton-why <span style={{ color: 'rgba(255,255,255,0.45)' }}>(subject: "src/checkout/payment.ts")</span>
            </TLine>
            <TLine from={t2} indent={34} color="rgba(255,255,255,0.75)">
              <div style={{ borderLeft: `3px solid ${C.t500}`, paddingLeft: 18, marginTop: 6 }}>
                <span style={{ color: '#fff', fontWeight: 700 }}>Guarded by FENCE-1: Keep the payment retry loop.</span>
                {'\n'}SHOP-8: a single failed call to the payment provider dropped 4% of orders.
                {'\n'}Owner: Aje Success. <span style={{ color: '#ff8f7a', fontWeight: 700 }}>Risk of removing it: high.</span>
              </div>
            </TLine>
            <div style={{ height: 18 }} />
            <TLine from={t3} color="#fff">
              <span style={{ color: C.t400 }}>⏺ </span>I haven't changed anything: a team decision guards this code, and the wrapper isn't actually redundant.
            </TLine>
            <TLine from={t3 + 12} indent={34} color="rgba(255,255,255,0.75)">
              • `charge()` does a single fetch with no retry of its own, and it "times out under load".
            </TLine>
            <TLine from={t3 + 22} indent={34} color="rgba(255,255,255,0.75)">
              • If you still want it gone, the fence owner can tell me to go ahead, with a reason for the override.
            </TLine>
          </div>
          </div>
        </div>
      </AbsoluteFill>
      <div style={{ position: 'absolute', bottom: 34, width: '100%', textAlign: 'center', fontFamily: FONT, fontSize: 20, color: 'rgba(255,255,255,0.45)' }}>A real run of Claude Code against the Chesterton MCP endpoint, lightly trimmed</div>
    </AbsoluteFill>
  );
}

// 9 ── Bitbucket ───────────────────────────────────────────────────────────
export function Bitbucket({ dur }: SceneProps) {
  const cam = useCamera([
    { at: 0, u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.16), u: 0.5, v: 0.5, s: 1 },
    { at: at(dur, 0.36), u: 0.69, v: 0.53, s: 1.7 },
    { at: dur, u: 0.69, v: 0.53, s: 1.78 },
  ]);
  return (
    <AbsoluteFill>
      <Backdrop tint="#e3eeff" />
      <Header n="7" label="Guard · Bitbucket" title="Fences travel with the code" out={at(dur, 0.3)} />
      <MacBook url="bitbucket.org/chesterton-demo/shop/pull-requests/1" cam={cam} y={60} scale={0.92}>
        <Page src="real/bitbucket-pr.jpg" fit="contain" position="top left" />
      </MacBook>
      <Pop from={at(dur, 0.5)} x={520} y={840} style={{ width: 640, padding: '24px 28px', fontFamily: FONT }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Logo brand="bitbucket" size={28} />
          <span style={{ fontSize: 24, fontWeight: 700, color: C.ink }}>Chesterton fences</span>
          <span style={{ marginLeft: 'auto', padding: '4px 10px', borderRadius: 6, background: C.redBg, color: C.red, fontSize: 17, fontWeight: 700 }}>Did not pass</span>
        </div>
        <div style={{ marginTop: 14, fontSize: 21, lineHeight: 1.45, color: C.muted }}>
          Removing <code style={{ fontFamily: MONO, color: C.ink }}>withRetry</code> is blocked by <b style={{ color: C.ink }}>FENCE-1</b>. To go ahead, ask the owner or add <code style={{ fontFamily: MONO, color: C.ink }}>chesterton-override: FENCE-1 &lt;reason&gt;</code>.
        </div>
      </Pop>
    </AbsoluteFill>
  );
}

// 10 ── Built on Atlassian ─────────────────────────────────────────────────
export function Built({ dur }: SceneProps) {
  const hist = useSpringAt(4, 16);
  const strip = at(dur, 0.42);
  const out = useRamp(strip - 6, 16);
  const items: Array<{ brand: 'atlassian' | 'jira' | 'bitbucket' | 'mcp' | 'claude'; label: string }> = [
    { brand: 'atlassian', label: 'Forge' },
    { brand: 'atlassian', label: 'Forge SQL' },
    { brand: 'jira', label: 'Jira' },
    { brand: 'atlassian', label: 'Rovo' },
    { brand: 'mcp', label: 'Atlassian MCP' },
    { brand: 'bitbucket', label: 'Bitbucket' },
  ];
  return (
    <AbsoluteFill>
      <Backdrop />
      <Header n="8" label="Built on Atlassian" title="A record you can trust, on a platform you already run" />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', top: 120, opacity: 1 - out, transform: `scale(${0.94 + 0.06 * hist - out * 0.05})` }}>
        <div style={{ borderRadius: 20, overflow: 'hidden', boxShadow: '0 40px 90px -30px rgba(40,25,10,0.5)', border: `1px solid ${C.line}`, opacity: hist }}>
          <Crop src="shots/fence-history.png" size={[2880, 4800]} x={1790} y={2230} w={1060} h={640} width={1100} />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', top: 100, fontFamily: FONT }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 360px)', gap: 26 }}>
          {items.map((it, i) => (
            <Badge key={it.label} brand={it.brand} label={it.label} from={strip + i * 5} />
          ))}
        </div>
        <Facts from={strip + 40} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Facts({ from }: { from: number }) {
  const s = useRamp(from, 20);
  const chips = ['Runs entirely on Forge', 'Eligible for Runs on Atlassian', '204 automated tests', 'Bitbucket companion app'];
  return (
    <div style={{ display: 'flex', gap: 16, marginTop: 44, opacity: s, transform: `translateY(${(1 - s) * 14}px)` }}>
      {chips.map((c) => (
        <div key={c} style={{ padding: '10px 18px', borderRadius: 999, background: C.t50, border: `1px solid ${C.t200}`, color: C.t700, fontSize: 21, fontWeight: 600 }}>
          {c}
        </div>
      ))}
    </div>
  );
}

// 11 ── Close ──────────────────────────────────────────────────────────────
export function Close({ dur }: SceneProps) {
  const m = useSpringAt(2, 12);
  const w = useRamp(10, 18);
  const t = useRamp(18, 18);
  const foot = useRamp(at(dur, 0.45), 20);
  const { fps } = useVideoConfig();
  const f = useCurrentFrame();
  const bob = Math.sin((f / fps) * 2) * 4;
  return (
    <AbsoluteFill>
      <Backdrop dark />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', fontFamily: FONT }}>
        <div style={{ ...POST_VARS, transform: `scale(${0.5 + 0.5 * m}) translateY(${bob}px)`, opacity: m }}>
          <Post mood="happy" size={190} />
        </div>
        <div style={{ marginTop: 18, fontSize: 104, fontWeight: 750, letterSpacing: -3.5, color: '#fff', opacity: w, transform: `translateY(${(1 - w) * 18}px)` }}>Chesterton</div>
        <div style={{ marginTop: 6, fontSize: 38, color: C.t200, fontWeight: 600, opacity: t }}>Every fence has a reason.</div>
        <div style={{ position: 'absolute', bottom: 70, display: 'flex', alignItems: 'center', gap: 30, opacity: foot, color: 'rgba(255,255,255,0.6)', fontSize: 22 }}>
          <span>Codegeist 2026 · Apps for Software Teams</span>
          <span style={{ opacity: 0.4 }}>|</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Logo brand="atlassian" size={24} color="#fff" /> Built on Forge
          </span>
          <Logo brand="jira" size={24} color="#fff" />
          <Logo brand="bitbucket" size={24} color="#fff" />
          <Logo brand="mcp" size={24} color="#fff" />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
