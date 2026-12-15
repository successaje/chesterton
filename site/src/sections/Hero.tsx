import { motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ArrowRight, PlayIcon } from '../components/Icons';
import { useTheme } from '../lib/theme';
import { HeroFallback } from '../three/HeroFallback';
import { hasWebGL } from '../three/webgl';

const FenceScene = lazy(() => import('../three/FenceScene'));

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  const { theme } = useTheme();
  const reduce = useReducedMotion() ?? false;
  const stage = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [webgl] = useState(hasWebGL);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? true), {
      rootMargin: '80px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const fade = (delay: number) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, delay, ease },
  });

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-backdrop" aria-hidden="true" />
      <div className="container hero-copy">
        <motion.a href="#how" className="hero-badge" {...fade(0)}>
          <span className="hero-badge-dot" />
          Atlassian Codegeist 2026 entry
          <ArrowRight size={13} className="arrow" />
        </motion.a>
        <motion.h1 id="hero-title" className="hero-title" {...fade(0.06)}>
          Every fence has <span className="hero-title-accent">a reason.</span>
        </motion.h1>
        <motion.p className="hero-sub" {...fade(0.14)}>
          Chesterton remembers why your team decided something, guards it in Jira, Bitbucket and
          coding agents, and tells you when the reason is gone and the fence can come down.
        </motion.p>
        <motion.div className="hero-ctas" {...fade(0.22)}>
          <a href="#install" className="btn btn-primary">
            Install for Jira <ArrowRight size={16} className="arrow" />
          </a>
          <a href="#demo" className="btn btn-secondary">
            <PlayIcon size={16} /> Watch the demo
          </a>
        </motion.div>
        <motion.p className="hero-built" {...fade(0.3)}>
          Built on Atlassian Forge <span aria-hidden="true">·</span> Rovo{' '}
          <span aria-hidden="true">·</span> Teamwork Graph
        </motion.p>
      </div>

      <div ref={stage} className={`hero-stage${ready ? ' is-ready' : ''}`}>
        {webgl ? (
          <ErrorBoundary fallback={<HeroFallback />}>
            <Suspense fallback={null}>
              <FenceScene
                theme={theme}
                animate={!reduce}
                visible={visible}
                onReady={() => setReady(true)}
              />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <HeroFallback />
        )}
        <p className="sr-only">
          Illustration: a wooden picket fence at golden hour. One picket glows teal and lifts away
          because it is safe to remove. Another carries an amber tag because it is under review.
        </p>
      </div>
    </section>
  );
}
