import { useInView, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Steps through a small storyboard while the element is on screen.
 * With reduced motion it rests on `still` (usually the last, most telling step).
 */
export function useStepLoop<T extends Element>(
  durations: number[],
  still = durations.length - 1,
): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduce || !inView) return;
    const id = window.setTimeout(
      () => setStep((s) => (s + 1) % durations.length),
      durations[step] ?? 2000,
    );
    return () => window.clearTimeout(id);
  }, [reduce, inView, step, durations]);

  return [ref, reduce ? still : step];
}
