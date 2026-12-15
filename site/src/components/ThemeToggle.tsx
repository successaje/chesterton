import { motion } from 'motion/react';
import { useTheme, type ThemePref } from '../lib/theme';
import { MonitorIcon, MoonIcon, SunIcon } from './Icons';

const OPTIONS: Array<{ value: ThemePref; label: string; Icon: typeof SunIcon }> = [
  { value: 'light', label: 'Light theme', Icon: SunIcon },
  { value: 'system', label: 'Match system theme', Icon: MonitorIcon },
  { value: 'dark', label: 'Dark theme', Icon: MoonIcon },
];

export function ThemeToggle() {
  const { pref, setPref } = useTheme();
  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Color theme">
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = pref === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            className={active ? 'is-active' : undefined}
            onClick={() => setPref(value)}
          >
            {active && (
              <motion.span
                layoutId="theme-pill"
                className="theme-toggle-pill"
                transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              />
            )}
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}
