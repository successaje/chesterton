import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { CalendarClock, CloudFog, Moon, Plus, Search, Sun, TriangleAlert, Unlock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { call, type Context } from '../api/client';
import type { Fence, FenceStatus, Forecast, SetupInfo, TourState } from '../api/types';
import { FenceDetail } from '../components/FenceDetail';
import { FenceWizard } from '../components/FenceWizard';
import { FenceCard } from '../components/fence';
import { Tour } from '../components/Tour';
import { Button, Sheet, Skeleton, Tabs, useToast } from '../components/ui';
import { Logo } from '../illustrations/Logo';
import { Post } from '../illustrations/Post';
import { Sky } from '../illustrations/Sky';
import { currentMode, setMode } from '../lib/theme';
import { useAsync } from '../lib/useAsync';

type Filter = 'live' | FenceStatus | 'all';

export function Home({ ctx }: { ctx: Context }) {
  const state = useAsync(() => call('overview'));
  const [setup, setSetup] = useState<SetupInfo>();
  // The tour is optional: if this fails, Chesterton works as usual.
  const loadSetup = useCallback(() => call('setup').then(setSetup, () => undefined), []);
  useEffect(() => {
    void loadSetup();
  }, [loadSetup]);
  const [filter, setFilter] = useState<Filter>('live');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string>();
  const [wizard, setWizard] = useState<{ fence?: Fence } | null>(null);

  const fences = state.data?.fences ?? [];
  const weather = state.data?.weather;

  const counts = useMemo(() => {
    const c: Record<string, number> = { live: 0, all: fences.length };
    for (const f of fences) {
      c[f.status] = (c[f.status] ?? 0) + 1;
      if (f.status !== 'retired' && f.status !== 'superseded') c.live! += 1;
    }
    return c;
  }, [fences]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fences
      .filter((f) => (filter === 'all' ? true : filter === 'live' ? f.status !== 'retired' && f.status !== 'superseded' : f.status === filter))
      .filter((f) => !q || [f.key, f.title, f.statement, f.rationale, ...f.rejectedAlternatives].some((s) => s.toLowerCase().includes(q)))
      .sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
  }, [fences, filter, query]);

  const replace = (f: Fence) => state.setData((prev) => (prev ? { ...prev, fences: upsert(prev.fences, f) } : prev!));
  const refreshWeather = () => void call('overview').then(state.setData);

  // Jira tells Chesterton about a change a few seconds after it happens, so
  // after a tour step look again while the trigger catches up.
  const onTour = (tour: TourState | null) => {
    setSetup((prev) => (prev ? { ...prev, tour } : prev));
    refreshWeather();
    const recheck = () => void call('tourRecheck').then(state.setData, () => undefined);
    for (const ms of [4000, 10000, 20000]) setTimeout(recheck, ms);
  };

  return (
    <div className="home">
      <header className="topbar">
        <div className="row gap-12">
          <Logo size={28} />
          <span className="wordmark">Chesterton</span>
          <span className="topbar-tag">Every fence has a reason</span>
        </div>
        <div className="row">
          {ctx.mock && <ThemeToggle />}
          <Button variant="timber" icon={<Plus />} onClick={() => setWizard({})}>
            Put up a fence
          </Button>
        </div>
      </header>

      <main className="home-main">
        {setup && state.data && (setup.tour || fences.length === 0) && <Tour setup={setup} siteUrl={ctx.siteUrl} onChanged={onTour} onRefresh={loadSetup} onReset={() => (void loadSetup(), refreshWeather())} />}

        <WeatherHero weather={weather} fences={fences} onOpen={setOpenId} onConfirmed={(f) => (replace(f), refreshWeather())} />

        <section className="registry">
          <div className="registry-bar">
            <Tabs<Filter>
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'live', label: 'Live', count: counts.live },
                { value: 'under_review', label: 'Under review', count: counts.under_review ?? 0 },
                { value: 'safe_to_remove', label: 'Safe to remove', count: counts.safe_to_remove ?? 0 },
                { value: 'standing', label: 'Standing', count: counts.standing ?? 0 },
                { value: 'all', label: 'All', count: counts.all },
              ]}
            />
            <label className="search">
              <Search size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search decisions, reasons, rejected options" aria-label="Search fences" />
              {!query && <span className="kbd">/</span>}
            </label>
          </div>

          {!state.data ? (
            <div className="grid">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={188} radius={12} />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <EmptyRegistry hasAny={fences.length > 0} query={query} onCreate={() => setWizard({})} tourShown={!!setup?.isAdmin && !setup.tour && fences.length === 0} />
          ) : (
            <motion.div layout className="grid">
              <AnimatePresence mode="popLayout">
                {visible.map((f, i) => (
                  <FenceCard key={f.id} fence={f} index={i} onOpen={(x) => setOpenId(x.id)} />
                ))}
              </AnimatePresence>
            </motion.div>
          )}
        </section>
      </main>

      <footer className="home-foot">
        <span>
          “Don’t ever take a fence down until you know the reason it was put up.” <em>— G. K. Chesterton</em>
        </span>
        <span className="subtlest">Re-checked nightly and on every related change</span>
      </footer>

      <Sheet open={!!openId} onClose={() => setOpenId(undefined)} label="Fence">
        {openId && (
          <FenceDetail
            fenceId={openId}
            siteUrl={ctx.siteUrl}
            onClose={() => setOpenId(undefined)}
            onChanged={(f) => (replace(f), refreshWeather())}
            onEdit={(fence) => {
              setOpenId(undefined);
              setWizard({ fence });
            }}
          />
        )}
      </Sheet>

      <FenceWizard
        open={!!wizard}
        fence={wizard?.fence}
        onClose={() => setWizard(null)}
        onSaved={(f) => {
          setWizard(null);
          replace(f);
          refreshWeather();
          setOpenId(f.id);
        }}
      />
      <SlashToFocus />
    </div>
  );
}

const RANK: Record<FenceStatus, number> = { under_review: 0, safe_to_remove: 1, standing: 2, superseded: 3, retired: 4 };
const rank = (f: Fence) => RANK[f.status];
const upsert = (list: Fence[], f: Fence) => (list.some((x) => x.id === f.id) ? list.map((x) => (x.id === f.id ? f : x)) : [f, ...list]);

// ── Weather ─────────────────────────────────────────────────────────────────

function WeatherHero({ weather, fences, onOpen, onConfirmed }: { weather?: Forecast; fences: Fence[]; onOpen: (id: string) => void; onConfirmed: (f: Fence) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string>();

  if (!weather) {
    return (
      <section className="weather card">
        <Skeleton width={120} height={120} radius={60} />
        <div className="stack gap-8 grow">
          <Skeleton width={140} height={12} />
          <Skeleton width="70%" height={28} />
          <Skeleton width="40%" height={14} />
        </div>
      </section>
    );
  }

  const confirm = async (fenceId: string, assumptionId: string, answer: 'still_true' | 'no_longer_true') => {
    setBusy(assumptionId);
    try {
      const f = await call('confirmAssumption', { id: fenceId, assumptionId, answer });
      onConfirmed(f);
      toast(answer === 'still_true' ? 'Confirmed. See you next cycle.' : 'Marked no longer true.');
    } catch {
      toast('Could not save that answer', 'error');
    } finally {
      setBusy(undefined);
    }
  };

  const agenda = weather.storms.length + weather.clearings.length + weather.due.length + weather.fog.length;
  const date = new Date(weather.date).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section className={`weather card weather-${weather.sky}`}>
      <div className="weather-glow" aria-hidden />
      <div className="weather-top">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
          <Sky sky={weather.sky} size={112} />
        </motion.div>
        <div className="stack gap-8 grow">
          <span className="eyebrow">Decision Weather · {date}</span>
          <h1 className="weather-headline">{weather.headline}</h1>
          <span className="subtle">
            {weather.sky === 'clear'
              ? 'Every reason still holds. Nothing to revisit today.'
              : weather.sky === 'stormy'
                ? 'Something your team decided is no longer true. Worth a look today.'
                : 'A few fences need a person to confirm they still hold.'}
          </span>
        </div>
      </div>

      <div className="stats">
        <Stat label="Standing" value={fences.filter((f) => f.status === 'standing').length} tone="standing" />
        <Stat label="Under review" value={weather.storms.length} tone="under_review" />
        <Stat label="Safe to remove" value={weather.clearings.length} tone="safe_to_remove" />
        <Stat label="Confirmations due" value={weather.due.length} tone="due" />
      </div>

      {agenda > 0 && (
        <div className="agenda">
          {weather.storms.map((f) => {
            const broken = f.assumptions.find((a) => a.lastEvaluation?.state === 'broken');
            return (
              <AgendaItem key={f.id} icon={<TriangleAlert size={18} />} tone="storm" title={`Revisit ${f.key}: ${f.title}`} detail={broken ? `“${broken.text}” no longer holds. ${broken.lastEvaluation?.observed ?? ''}` : 'A condition broke.'} onClick={() => onOpen(f.id)} action="Review" />
            );
          })}
          {weather.clearings.map((f) => (
            <AgendaItem key={f.id} icon={<Unlock size={18} />} tone="clear" title={`${f.key} can come down: ${f.title}`} detail="Every reason it was put up is gone." onClick={() => onOpen(f.id)} action="Open" />
          ))}
          {weather.due.map((d) => (
            <div key={`${d.fence.id}-${d.assumption.id}`} className="agenda-item agenda-due">
              <span className="agenda-icon">
                <CalendarClock size={18} />
              </span>
              <div className="grow stack gap-4">
                <span className="h4">Is this still true? “{d.assumption.text}”</span>
                <button className="link-quiet body-sm" onClick={() => onOpen(d.fence.id)}>
                  {d.fence.key}: {d.fence.title}
                </button>
              </div>
              <div className="row gap-4">
                <Button size="sm" onClick={() => confirm(d.fence.id, d.assumption.id, 'still_true')} disabled={busy === d.assumption.id}>
                  Yes
                </Button>
                <Button size="sm" variant="subtle" onClick={() => confirm(d.fence.id, d.assumption.id, 'no_longer_true')} disabled={busy === d.assumption.id}>
                  No
                </Button>
              </div>
            </div>
          ))}
          {weather.fog.map((x) => (
            <AgendaItem key={`${x.fence.id}-${x.assumption.id}`} icon={<CloudFog size={18} />} tone="fog" title={`Could not check “${x.assumption.text}”`} detail={`${x.fence.key}: ${x.assumption.lastEvaluation?.observed ?? ''}`} onClick={() => onOpen(x.fence.id)} action="Fix" />
          ))}
        </div>
      )}
    </section>
  );
}

function AgendaItem({ icon, tone, title, detail, onClick, action }: { icon: React.ReactNode; tone: string; title: string; detail: string; onClick: () => void; action: string }) {
  return (
    <div className={`agenda-item agenda-${tone}`}>
      <span className="agenda-icon">{icon}</span>
      <div className="grow stack gap-4">
        <span className="h4">{title}</span>
        <span className="body-sm subtle">{detail}</span>
      </div>
      <Button size="sm" onClick={onClick}>
        {action}
      </Button>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  const reduced = useReducedMotion() || new URLSearchParams(window.location.search).has('still');
  const mv = useMotionValue(reduced ? value : 0);
  const rounded = useTransform(mv, (v) => Math.round(v));
  useEffect(() => {
    if (reduced) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.9, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [mv, value, reduced]);
  return (
    <div className={`stat stat-${tone}`}>
      <motion.span className="stat-value tabular">{rounded}</motion.span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function EmptyRegistry({ hasAny, query, onCreate, tourShown }: { hasAny: boolean; query: string; onCreate: () => void; tourShown?: boolean }) {
  return (
    <div className="empty card">
      <Post mood={hasAny ? 'thinking' : 'calm'} size={112} sign={hasAny ? undefined : 'HELLO'} />
      <h2 className="h2">{hasAny ? (query ? `No fences match “${query}”` : 'Nothing in this view') : 'No fences yet'}</h2>
      <p className="subtle" style={{ maxWidth: 420, margin: 0 }}>
        {hasAny
          ? 'Try another tab or search for a reason, a rejected option or a work item key.'
          : tourShown
            ? 'Load the sample workspace above to see Chesterton at work, or put up a fence of your own.'
            : 'A fence is a decision with a reason. Put one up after your next incident or architecture call, and Chesterton will guard it and tell you when it can come down.'}
      </p>
      {!hasAny && (
        <Button variant="timber" icon={<Plus />} onClick={onCreate}>
          Put up your first fence
        </Button>
      )}
    </div>
  );
}

function ThemeToggle() {
  const [mode, setLocal] = useState(currentMode());
  return (
    <Button
      variant="subtle"
      iconOnly
      aria-label={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`}
      icon={mode === 'dark' ? <Sun /> : <Moon />}
      onClick={() => {
        const next = mode === 'dark' ? 'light' : 'dark';
        void setMode(next).then(() => setLocal(next));
      }}
    />
  );
}

function SlashToFocus() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('.search input')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return null;
}

