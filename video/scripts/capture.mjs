// Captures sharp (2x) stills of the Chesterton UI from the local preview
// (static/app, `npm run dev` on :5173) for the video's close-ups.
// Drives a headless Chromium over the DevTools protocol; no extra packages.
//
//   node scripts/capture.mjs            # every shot
//   node scripts/capture.mjs wizard     # shots whose name contains "wizard"
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.PREVIEW_URL ?? 'http://localhost:5173/';
const OUT = fileURLToPath(new URL('../public/shots/', import.meta.url));
const SCALE = 2;

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(homedir(), 'Library/Caches/ms-playwright');
  const dirs = readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
  for (const d of dirs) {
    for (const sub of readdirSync(join(root, d))) {
      const p = join(root, d, sub, 'chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  }
  throw new Error('No headless Chromium found; set CHROME=/path/to/chrome');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  const port = 9300 + Math.floor(Math.random() * 500);
  const proc = spawn(chromePath(), [`--remote-debugging-port=${port}`, '--headless', '--no-first-run', '--hide-scrollbars', '--font-render-hinting=none', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return { proc, ws: page.webSocketDebuggerUrl };
    } catch {}
    await sleep(100);
  }
  throw new Error('Chromium did not start');
}

function client(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
  };
  const ready = new Promise((r) => (ws.onopen = r));
  const send = async (method, params = {}) => {
    await ready;
    return new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  };
  return { send, close: () => ws.close() };
}

// Page helpers, run inside the page.
const PAGE_HELPERS = `
window.__byText = (text, sel = 'button, a, [role=button], [role=tab], li, div, span, h1, h2, h3') => {
  const all = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null);
  const exact = all.filter((e) => e.textContent.trim() === text);
  const pick = exact.length ? exact : all.filter((e) => e.textContent.includes(text));
  return pick.sort((a, b) => a.textContent.length - b.textContent.length)[0] ?? null;
};`;

async function run(cdp, steps) {
  const evaluate = async (expr) => {
    const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed');
    return r.result.value;
  };
  for (const s of steps) {
    if (s.click) {
      await evaluate(PAGE_HELPERS);
      const ok = await evaluate(`((() => { const e = __byText(${JSON.stringify(s.click)}, ${JSON.stringify(s.sel ?? 'button, a, [role=button], [role=tab]')}); if (!e) return false; e.click(); return true; })())`);
      if (!ok) throw new Error(`No element with text "${s.click}"`);
    } else if (s.focus) {
      const ok = await evaluate(`(() => { const e = document.querySelector(${JSON.stringify(s.focus)}); if (!e) return false; e.focus(); return true; })()`);
      if (!ok) throw new Error(`No element ${s.focus}`);
    } else if (s.type) {
      await cdp.send('Input.insertText', { text: s.type });
    } else if (s.key) {
      for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: s.key, code: s.key, windowsVirtualKeyCode: s.key === 'Enter' ? 13 : 0 });
    } else if (s.eval) {
      await evaluate(s.eval);
    } else if (s.snap) {
      await sleep(s.settle ?? 350);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, `${s.snap}.png`), Buffer.from(data, 'base64'));
      console.log(`  ${s.snap}.png`);
    } else if (s.wait) {
      await sleep(s.wait);
    }
    await sleep(s.after ?? 250);
  }
}

const SHOTS = [
  { name: 'home', url: '?', size: [1440, 900], steps: [{ wait: 1200 }] },
  { name: 'home-weather', url: '?', size: [1440, 900], steps: [{ wait: 1000 }, { eval: "document.querySelector('.weather, [class*=weather]')?.scrollIntoView({block:'start'})" }, { wait: 500 }] },
  {
    name: 'wizard-empty',
    url: '?',
    size: [1440, 900],
    steps: [
      { wait: 1000 },
      { click: 'Put up a fence' },
      { wait: 700 },
      { focus: '.dialog input' },
      { type: 'REST for the mobile API' },
      { focus: '.dialog textarea' },
      { type: 'Mobile clients call REST endpoints. No GraphQL gateway.' },
      { eval: "document.querySelectorAll('.dialog textarea')[1]?.focus()" },
      { type: 'Two mobile clients did not justify a gateway and its schema work.' },
      { click: 'Next' },
      { wait: 500 },
    ],
  },
  {
    name: 'wizard-checked',
    url: '?',
    size: [1440, 900],
    steps: [
      { wait: 1000 },
      { click: 'Put up a fence' },
      { wait: 700 },
      { focus: '.dialog input' },
      { type: 'REST for the mobile API' },
      { focus: '.dialog textarea' },
      { type: 'Mobile clients call REST endpoints. No GraphQL gateway.' },
      { eval: "document.querySelectorAll('.dialog textarea')[1]?.focus()" },
      { type: 'Two mobile clients did not justify a gateway and its schema work.' },
      { click: 'Next' },
      { wait: 400 },
      { eval: "document.querySelector('.dialog input')?.focus()" },
      { type: 'Fewer than 3 mobile clients in MOB' },
      { wait: 1500 },
    ],
  },
  {
    name: 'typing',
    url: '?',
    size: [1440, 900],
    steps: [
      { wait: 1000 },
      { click: 'Put up a fence' },
      { wait: 700 },
      { focus: '.dialog input' },
      { type: 'REST for the mobile API' },
      { focus: '.dialog textarea' },
      { type: 'Mobile clients call REST endpoints. No GraphQL gateway.' },
      { eval: "document.querySelectorAll('.dialog textarea')[1]?.focus()" },
      { type: 'Two mobile clients did not justify a gateway and its schema work.' },
      { click: 'Next' },
      { wait: 400 },
      { snap: 'type-00' },
      { eval: "document.querySelector('.dialog input')?.focus()" },
      ...'Fewer than 3 mobile clients in MOB'.split(' ').flatMap((w, i, all) => [{ type: (i ? ' ' : '') + w }, { snap: `type-${String(i + 1).padStart(2, '0')}`, settle: i === all.length - 1 ? 1400 : 300 }]),
    ],
  },
  { name: 'panel-override', url: '?module=chesterton-issue-panel&issue=SHOP-142', size: [1000, 760], steps: [{ wait: 1500 }, { click: 'Go ahead anyway' }, { wait: 800 }] },
  { name: 'fence-history', url: '?', size: [1440, 2400], steps: [{ wait: 1000 }, { click: 'Keep the payment retry loop', sel: 'a, button, [role=button], h3, div, span' }, { wait: 1200 }, { eval: "(() => { let e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && x.textContent.includes('Tamper-evident')); const target = e; while (e) { if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') { e.scrollTop = target.offsetTop - 120; } e = e.parentElement; } })()" }, { wait: 600 }] },
  { name: 'panel-contradiction', url: '?module=chesterton-issue-panel&issue=SHOP-142', size: [560, 480], steps: [{ wait: 1500 }] },
  { name: 'panel-incident', url: '?module=chesterton-issue-panel&issue=INC-307', size: [560, 420], steps: [{ wait: 1500 }] },
  { name: 'fence-detail', url: '?', size: [1440, 900], steps: [{ wait: 1000 }, { click: 'Keep the payment retry loop', sel: 'a, button, [role=button], h3, div, span' }, { wait: 1200 }] },
];

const only = process.argv[2];
mkdirSync(OUT, { recursive: true });
const { proc, ws } = await launch();
const cdp = client(ws);
try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  for (const shot of SHOTS.filter((s) => !only || s.name.includes(only))) {
    const [w, h] = shot.size;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: SCALE, mobile: false });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: shot.dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Page.navigate', { url: BASE + shot.url });
    await sleep(800);
    try {
      await run(cdp, shot.steps);
    } catch (e) {
      console.error(`${shot.name}: ${e.message}`);
      continue;
    }
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(OUT, `${shot.name}.png`), Buffer.from(data, 'base64'));
    console.log(`${shot.name}.png`);
  }
} finally {
  cdp.close();
  proc.kill();
}
