import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';

// ── Brand ────────────────────────────────────────────────────────────────
export const C = {
  bg: '#fbfaf8',
  bgSoft: '#f5f2ed',
  ink: '#191613',
  muted: '#5c544b',
  subtle: '#8a8075',
  line: 'rgba(40, 30, 20, 0.10)',
  t50: '#fdf6ec',
  t100: '#f9e7cf',
  t200: '#f1cc9c',
  t400: '#df9a4c',
  t500: '#c8792c',
  t600: '#a65f1d',
  t700: '#844916',
  t900: '#3d2109',
  green: '#1f845a',
  greenBg: '#dcfff1',
  amber: '#a54800',
  amberBg: '#fff2cc',
  teal: '#206a83',
  tealBg: '#e7f9ff',
  red: '#c9372c',
  redBg: '#ffeceb',
  night: '#12100d',
  blue: '#0c66e4',
};
export const FONT = "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif";
export const MONO = "'SF Mono', ui-monospace, Menlo, monospace";
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

// ── Timing helpers ───────────────────────────────────────────────────────
/** 0→1 between two frames, eased. */
export function useRamp(from: number, length: number, easing = EASE) {
  const f = useCurrentFrame();
  return interpolate(f, [from, from + Math.max(1, length)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing });
}
/** A spring that starts at a frame. */
export function useSpringAt(from: number, damping = 18, mass = 0.9) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - from, fps, config: { damping, mass, stiffness: 120 } });
}
/** Frame for a fraction of a scene. */
export const at = (dur: number, p: number) => Math.round(dur * p);

// ── Backgrounds ──────────────────────────────────────────────────────────
export function Backdrop({ dark = false, tint = C.t100 }: { dark?: boolean; tint?: string }) {
  const f = useCurrentFrame();
  const drift = Math.sin(f / 90) * 30;
  if (dark) {
    return (
      <AbsoluteFill style={{ background: C.night }}>
        <AbsoluteFill style={{ background: `radial-gradient(900px 600px at ${50 + drift / 20}% 38%, rgba(200,121,44,0.22), transparent 70%)` }} />
        <AbsoluteFill style={{ background: 'radial-gradient(1200px 700px at 50% 120%, rgba(166,95,29,0.18), transparent 70%)' }} />
        <Grain opacity={0.06} />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <AbsoluteFill style={{ background: `radial-gradient(1100px 700px at ${18 + drift / 30}% -10%, ${tint}, transparent 70%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(900px 600px at 105% 110%, rgba(32,106,131,0.07), transparent 70%)' }} />
      <AbsoluteFill
        style={{
          backgroundImage: 'radial-gradient(rgba(60,40,20,0.10) 1.2px, transparent 1.4px)',
          backgroundSize: '28px 28px',
          backgroundPosition: `${drift / 3}px 0px`,
          maskImage: 'radial-gradient(1200px 800px at 50% 45%, transparent 35%, black 100%)',
          WebkitMaskImage: 'radial-gradient(1200px 800px at 50% 45%, transparent 35%, black 100%)',
          opacity: 0.55,
        }}
      />
    </AbsoluteFill>
  );
}

function Grain({ opacity }: { opacity: number }) {
  return (
    <AbsoluteFill
      style={{
        opacity,
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")",
      }}
    />
  );
}

// ── Text ─────────────────────────────────────────────────────────────────
/** Scene header: a small chapter label and a headline, centered at the top. */
export function Header({ n, label, title, start = 4, out, dark }: { n: string; label: string; title: ReactNode; start?: number; out?: number; dark?: boolean }) {
  const f = useCurrentFrame();
  const a = useRamp(start, 18);
  const b = useRamp(start + 6, 22);
  const gone = out === undefined ? 1 : interpolate(f, [out, out + 14], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', top: 44, left: 0, right: 0, textAlign: 'center', opacity: gone, fontFamily: FONT }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          padding: '6px 14px 6px 8px',
          borderRadius: 999,
          background: dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.75)',
          border: `1px solid ${dark ? 'rgba(255,255,255,0.12)' : C.line}`,
          fontSize: 17,
          fontWeight: 600,
          color: dark ? C.t200 : C.t700,
          letterSpacing: 0.3,
          opacity: a,
          transform: `translateY(${(1 - a) * 10}px)`,
        }}
      >
        <span style={{ background: C.t600, color: '#fff', borderRadius: 999, padding: '2px 9px', fontSize: 14 }}>{n}</span>
        {label}
      </div>
      <div
        style={{
          marginTop: 14,
          fontSize: 46,
          fontWeight: 700,
          letterSpacing: -1.2,
          color: dark ? '#fff' : C.ink,
          opacity: b,
          transform: `translateY(${(1 - b) * 16}px)`,
        }}
      >
        {title}
      </div>
    </div>
  );
}

/** Text that types itself between two frames. */
export function Typed({ text, from, cps = 22, cursor = true, style }: { text: string; from: number; cps?: number; cursor?: boolean; style?: CSSProperties }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const n = Math.max(0, Math.min(text.length, Math.floor(((f - from) / fps) * cps)));
  const blink = Math.floor(f / 15) % 2 === 0;
  const typing = n < text.length && f >= from;
  return (
    <span style={style}>
      {text.slice(0, n)}
      {cursor && (typing || blink) && f >= from ? <span style={{ opacity: 0.7, marginLeft: 1 }}>▍</span> : null}
    </span>
  );
}

// ── Device ───────────────────────────────────────────────────────────────
export const SCREEN_W = 1380;
export const BAR_H = 44;
export const VIEW_H = 731; // the page area below the browser bar
export const SCREEN_H = BAR_H + VIEW_H;

export interface Cam {
  /** Frame where this pose is reached. */
  at: number;
  /** Focus point in the page area, 0–1. */
  u: number;
  v: number;
  s: number;
}

/** Interpolates camera poses: each pose is held until the move to the next. */
export function useCamera(poses: Cam[]) {
  const f = useCurrentFrame();
  if (poses.length === 1) return poses[0]!;
  const frames = poses.map((p) => p.at);
  const pick = (k: 'u' | 'v' | 's') =>
    interpolate(
      f,
      frames,
      poses.map((p) => p[k]),
      { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE_IN_OUT },
    );
  return { at: f, u: pick('u'), v: pick('v'), s: pick('s') };
}

/**
 * A MacBook, drawn in CSS, with a browser window filling the screen.
 * `cam` zooms the whole device so a point of the page lands at the centre.
 */
export function MacBook({ url, children, cam = { at: 0, u: 0.5, v: 0.5, s: 1 }, y = 0, scale = 1, enter = 0 }: { url: string; children: ReactNode; cam?: Cam; y?: number; scale?: number; enter?: number }) {
  const rise = useSpringAt(enter, 20);
  const bezel = 18;
  const deviceW = SCREEN_W + bezel * 2;
  // Offset of the focus point from the device's centre, in device pixels.
  const dx = (cam.u - 0.5) * SCREEN_W;
  const dy = (cam.v - 0.5) * VIEW_H;
  const s = cam.s * scale;
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{
          transform: `translateY(${y + (1 - rise) * 80}px) scale(${s}) translate(${-dx}px, ${-dy}px)`,
          opacity: rise,
          willChange: 'transform',
        }}
      >
        <div
          style={{
            width: deviceW,
            padding: bezel,
            paddingBottom: bezel + 6,
            borderRadius: 34,
            background: 'linear-gradient(180deg, #2a2725, #121110)',
            boxShadow: '0 50px 120px -30px rgba(40,25,10,0.45), 0 20px 40px -20px rgba(40,25,10,0.35), inset 0 0 0 1.5px rgba(255,255,255,0.08)',
            position: 'relative',
          }}
        >
          {/* camera notch */}
          <div style={{ position: 'absolute', top: 5, left: '50%', width: 8, height: 8, marginLeft: -4, borderRadius: 8, background: '#3a3632' }} />
          <div style={{ width: SCREEN_W, height: SCREEN_H, borderRadius: 10, overflow: 'hidden', background: '#fff', position: 'relative' }}>
            <BrowserBar url={url} />
            <div style={{ position: 'absolute', top: BAR_H, left: 0, width: SCREEN_W, height: VIEW_H, overflow: 'hidden', background: '#fff' }}>{children}</div>
          </div>
        </div>
        {/* base */}
        <div style={{ position: 'relative', width: deviceW + 180, marginLeft: -90, height: 26 }}>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '4px 4px 26px 26px',
              background: 'linear-gradient(180deg, #d9d6d2 0%, #b9b5b0 55%, #8e8a85 100%)',
              boxShadow: '0 24px 40px -18px rgba(40,25,10,0.5)',
            }}
          />
          <div style={{ position: 'absolute', top: 0, left: '50%', width: 220, marginLeft: -110, height: 9, borderRadius: '0 0 10px 10px', background: '#a9a5a0' }} />
        </div>
      </div>
    </AbsoluteFill>
  );
}

function BrowserBar({ url }: { url: string }) {
  return (
    <div style={{ height: BAR_H, background: '#f1efec', borderBottom: '1px solid #e2ded8', display: 'flex', alignItems: 'center', padding: '0 16px', gap: 16, fontFamily: FONT }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => (
          <div key={c} style={{ width: 12, height: 12, borderRadius: 12, background: c }} />
        ))}
      </div>
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
        <div style={{ width: 560, height: 28, borderRadius: 8, background: '#fff', border: '1px solid #e2ded8', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 14, color: '#5c544b' }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#8a8075" strokeWidth="2.5">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          {url}
        </div>
      </div>
      <div style={{ width: 52 }} />
    </div>
  );
}

/** A screenshot filling the page area. */
export function Page({ src, fit = 'contain', opacity = 1, position = 'top center' }: { src: string; fit?: 'contain' | 'cover'; opacity?: number; position?: string }) {
  return <Img src={staticFile(src)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: fit, objectPosition: position, opacity }} />;
}

/** Shows `src` cropped to a region of the source image, at a given width. */
export function Crop({ src, size, x, y, w, h, width, style }: { src: string; size: [number, number]; x: number; y: number; w: number; h: number; width: number; style?: CSSProperties }) {
  const k = width / w;
  return (
    <div style={{ width, height: h * k, overflow: 'hidden', position: 'relative', ...style }}>
      <Img src={staticFile(src)} style={{ position: 'absolute', left: -x * k, top: -y * k, width: size[0] * k, height: size[1] * k, maxWidth: 'none' }} />
    </div>
  );
}

/** A floating card that pops in (and out) over the scene. */
export function Pop({ from, to, children, x, y, from3d = 0.9, style }: { from: number; to?: number; children: ReactNode; x: number; y: number; from3d?: number; style?: CSSProperties }) {
  const f = useCurrentFrame();
  const sIn = useSpringAt(from, 16);
  const out = to === undefined ? 0 : interpolate(f, [to, to + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: EASE });
  const sc = from3d + (1 - from3d) * sIn - out * 0.05;
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `translate(-50%, -50%) scale(${sc}) translateY(${(1 - sIn) * 30}px)`,
        opacity: Math.min(1, sIn * 1.4) * (1 - out),
        borderRadius: 18,
        overflow: 'hidden',
        background: '#fff',
        boxShadow: '0 40px 90px -25px rgba(40,25,10,0.45), 0 0 0 1px rgba(40,30,20,0.08)',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** A small label that sits next to a callout. */
export function Tag({ children, color = C.t700, bg = C.t50, from, x, y }: { children: ReactNode; color?: string; bg?: string; from: number; x: number; y: number }) {
  const s = useSpringAt(from, 14);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        transform: `translate(-50%, -50%) scale(${0.8 + 0.2 * s})`,
        opacity: s,
        padding: '10px 18px',
        borderRadius: 999,
        background: bg,
        color,
        border: `1px solid ${color}33`,
        fontFamily: FONT,
        fontWeight: 650,
        fontSize: 22,
        boxShadow: '0 12px 30px -12px rgba(40,25,10,0.35)',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </div>
  );
}

// ── Logos ────────────────────────────────────────────────────────────────
export function Mark({ size = 96, glow = false }: { size?: number; glow?: boolean }) {
  return <Img src={staticFile('fence.svg')} style={{ width: size, height: size, borderRadius: size * 0.25, boxShadow: glow ? '0 20px 60px -10px rgba(200,121,44,0.6)' : undefined }} />;
}

export const BRANDS = {
  atlassian: { file: 'atlassian', color: '#0052CC', name: 'Atlassian' },
  jira: { file: 'jira', color: '#0052CC', name: 'Jira' },
  bitbucket: { file: 'bitbucket', color: '#0052CC', name: 'Bitbucket' },
  claude: { file: 'claude', color: '#D97757', name: 'Claude Code' },
  mcp: { file: 'modelcontextprotocol', color: '#191613', name: 'MCP' },
} as const;

export function Logo({ brand, size = 40, color }: { brand: keyof typeof BRANDS; size?: number; color?: string }) {
  const b = BRANDS[brand];
  const url = `url(${staticFile(`logos/${b.file}.svg`)})`;
  return <div style={{ width: size, height: size, backgroundColor: color ?? b.color, WebkitMaskImage: url, maskImage: url, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' }} />;
}

/** A logo with a name, as a pill. `sub` names an Atlassian product without its own mark. */
export function Badge({ brand, label, from, dark }: { brand: keyof typeof BRANDS; label?: string; from: number; dark?: boolean }) {
  const s = useSpringAt(from, 15);
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 24px 14px 18px',
        borderRadius: 16,
        background: dark ? 'rgba(255,255,255,0.06)' : '#fff',
        border: `1px solid ${dark ? 'rgba(255,255,255,0.12)' : C.line}`,
        boxShadow: dark ? undefined : '0 14px 30px -18px rgba(40,25,10,0.35)',
        fontFamily: FONT,
        fontSize: 26,
        fontWeight: 650,
        color: dark ? '#fff' : C.ink,
        opacity: s,
        transform: `translateY(${(1 - s) * 24}px)`,
      }}
    >
      <Logo brand={brand} size={34} color={dark && brand === 'mcp' ? '#fff' : undefined} />
      {label ?? BRANDS[brand].name}
    </div>
  );
}
