import { AnimatePresence, motion } from 'motion/react';
import { useState, type KeyboardEvent } from 'react';
import { Reveal } from '../components/Reveal';
import { useTheme } from '../lib/theme';

const asset = (name: string) => `${import.meta.env.BASE_URL}${name}`;

interface Shot {
  id: string;
  tab: string;
  url: string;
  title: string;
  body: string;
  light: string;
  dark?: string;
  alt: string;
  width: number;
  height: number;
}

const SHOTS: Shot[] = [
  {
    id: 'weather',
    tab: 'Decision Weather',
    url: 'your-site.atlassian.net/jira/apps/chesterton',
    title: 'One digest a day',
    body: 'Clear, cloudy or stormy. What needs a fresh decision, what is safe to remove, and which confirmations are due.',
    light: 'weather-light.jpg',
    dark: 'weather-dark.jpg',
    alt: 'Decision Weather digest: two decisions to revisit and one fence safe to remove.',
    width: 800,
    height: 512,
  },
  {
    id: 'registry',
    tab: 'Fence registry',
    url: 'your-site.atlassian.net/jira/apps/chesterton/fences',
    title: 'Every decision, with its status',
    body: 'Search every fence, see its owner, its assumptions and whether they still hold.',
    light: 'registry-light.jpg',
    alt: 'The fence registry: a list of fences with Standing, Under review and Safe to remove statuses.',
    width: 800,
    height: 512,
  },
  {
    id: 'compiler',
    tab: 'Assumption compiler',
    url: 'your-site.atlassian.net/jira/apps/chesterton/new',
    title: 'See the check run before you save',
    body: 'The wizard compiles each assumption and runs it against your real Jira data, right then.',
    light: 'compiler-light.jpg',
    alt: 'The fence wizard: an assumption typed in plain words, with its tier and a live result.',
    width: 800,
    height: 512,
  },
  {
    id: 'safe',
    tab: 'Safe to remove',
    url: 'your-site.atlassian.net/jira/apps/chesterton/fences/FENCE-4',
    title: 'A fence whose reason is gone',
    body: 'OPS-77 is done, so finance no longer needs the 2am CSV export. Every reason is gone, so the guard drops to a warning until the owner takes the fence down.',
    light: 'safe-to-remove-dark.jpg',
    dark: 'safe-to-remove-dark.jpg',
    alt: 'A fence marked safe to remove because its only reason, a linked work item, is done.',
    width: 800,
    height: 512,
  },
];

export function Tour() {
  const { theme } = useTheme();
  const [index, setIndex] = useState(0);
  const shot = SHOTS[index]!;
  const src = asset(theme === 'dark' && shot.dark ? shot.dark : shot.light);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : SHOTS.length - 1)) % SHOTS.length;
    setIndex(next);
    document.getElementById(`tour-tab-${SHOTS[next]!.id}`)?.focus();
  };

  return (
    <section id="demo" className="section tour" aria-labelledby="tour-title">
      <div className="container">
        <Reveal className="section-head center">
          <p className="eyebrow">Product tour</p>
          <h2 id="tour-title" className="h2">
            Lives inside Jira.
          </h2>
          <p className="lede">
            Real screens from the app. The demo video is on its way; until then, here&rsquo;s the
            tour.
          </p>
        </Reveal>

        <Reveal delay={0.06}>
          <div className="tour-tabs" role="tablist" aria-label="Screens" onKeyDown={onKey}>
            {SHOTS.map((s, i) => (
              <button
                key={s.id}
                id={`tour-tab-${s.id}`}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-controls="tour-panel"
                tabIndex={i === index ? 0 : -1}
                className={`tour-tab${i === index ? ' is-active' : ''}`}
                onClick={() => setIndex(i)}
              >
                {i === index && (
                  <motion.span
                    layoutId="tour-pill"
                    className="tour-tab-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                )}
                <span className="tour-tab-label">{s.tab}</span>
              </button>
            ))}
          </div>

          <div
            id="tour-panel"
            role="tabpanel"
            aria-labelledby={`tour-tab-${shot.id}`}
            className="tour-panel"
          >
            <div className="browser">
              <div className="browser-bar">
                <span className="browser-lights" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="browser-url">
                  <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true">
                    <path
                      d="M2 5V3.5a3 3 0 0 1 6 0V5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.3"
                    />
                    <rect x="1" y="5" width="8" height="6.5" rx="1.5" fill="currentColor" />
                  </svg>
                  {shot.url}
                </span>
                <span className="browser-spacer" />
              </div>
              <div className="browser-view" style={{ aspectRatio: '800 / 512' }}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.img
                    key={src}
                    src={src}
                    alt={shot.alt}
                    width={shot.width}
                    height={shot.height}
                    loading="lazy"
                    decoding="async"
                    initial={{ opacity: 0, scale: 1.015 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  />
                </AnimatePresence>
              </div>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={shot.id}
                className="tour-caption"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.25 }}
              >
                <h3>{shot.title}</h3>
                <p>{shot.body}</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
