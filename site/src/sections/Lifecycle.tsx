import { motion } from 'motion/react';
import { Reveal } from '../components/Reveal';
import { Post, type Mood } from '../illustrations/Post';
import { useStepLoop } from '../lib/useStepLoop';

const STAGES: Array<{
  key: string;
  label: string;
  cls: string;
  mood: Mood;
  sign?: string;
  body: string;
  trigger: string;
}> = [
  {
    key: 'standing',
    label: 'Standing',
    cls: 'lozenge-standing',
    mood: 'calm',
    body: 'Every reason and every condition holds. Guards are on.',
    trigger: 'Recorded with its assumptions',
  },
  {
    key: 'review',
    label: 'Under review',
    cls: 'lozenge-review',
    mood: 'alert',
    body: 'A condition broke. The owner takes a fresh look, then re-affirms or changes the decision.',
    trigger: 'Any condition breaks',
  },
  {
    key: 'safe',
    label: 'Safe to remove',
    cls: 'lozenge-safe',
    mood: 'happy',
    sign: 'BYE!',
    body: 'Every reason is gone. Good news, and a ready-made clean-up list. Its guard drops to a warning until the owner takes it down.',
    trigger: 'Every reason is gone',
  },
  {
    key: 'retired',
    label: 'Retired',
    cls: 'lozenge-retired',
    mood: 'sleepy',
    body: 'The fence came down. Its history stays, hash-chained, so the next person can still ask why.',
    trigger: 'Someone takes it down',
  },
];

const DURATIONS = [2400, 2400, 2400, 2400];

export function Lifecycle() {
  const [ref, active] = useStepLoop<HTMLDivElement>(DURATIONS, 0);
  return (
    <section className="section lifecycle" aria-labelledby="lifecycle-title">
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow">Lifecycle</p>
          <h2 id="lifecycle-title" className="h2">
            Decisions that reopen themselves.
          </h2>
          <p className="lede">
            A check that can&rsquo;t run, or a confirmation that&rsquo;s overdue, never changes a
            status on its own. It shows up in the digest instead. Chesterton fails loud, never
            silent.
          </p>
        </Reveal>

        <div ref={ref} className="life-track">
          <div className="life-line" aria-hidden="true">
            <motion.div
              className="life-line-fill"
              animate={{ scaleX: active / (STAGES.length - 1) }}
              transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <ol className="life-stages">
            {STAGES.map((s, i) => {
              const on = i === active;
              const past = i < active;
              return (
                <li
                  key={s.key}
                  className={`life-stage${on ? ' is-active' : ''}${past ? ' is-past' : ''}`}
                >
                  <div className="life-node">
                    <motion.div
                      animate={{ scale: on ? 1 : 0.86, y: on ? -4 : 0 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                    >
                      <Post size={64} mood={s.mood} sign={on ? s.sign : undefined} />
                    </motion.div>
                  </div>
                  <p className="life-trigger">{i === 0 ? s.trigger : `↳ ${s.trigger}`}</p>
                  <span className={`lozenge ${s.cls}`}>{s.label}</span>
                  <p className="life-body">{s.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
