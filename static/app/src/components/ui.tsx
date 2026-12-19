import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import type { AssumptionTier, FenceStatus } from '../api/types';
import { avatarColour, initials, personName, STATUS_HINT, STATUS_LABEL } from '../lib/format';

// ── Button ──────────────────────────────────────────────────────────────────

type Variant = 'default' | 'primary' | 'timber' | 'subtle' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  loading?: boolean;
  iconOnly?: boolean;
}

export function Button({ variant = 'default', size = 'md', icon, loading, iconOnly, children, className = '', disabled, ...rest }: ButtonProps) {
  const cls = ['btn', variant !== 'default' && `btn-${variant}`, size === 'sm' && 'btn-sm', iconOnly && 'btn-icon', className].filter(Boolean).join(' ');
  return (
    <button type="button" className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="spinner" aria-hidden /> : icon}
      {!iconOnly && children}
    </button>
  );
}

// ── Lozenges and badges ─────────────────────────────────────────────────────

export function StatusLozenge({ status }: { status: FenceStatus }) {
  return (
    <span className={`lozenge lozenge-${status}`} title={STATUS_HINT[status]}>
      {STATUS_LABEL[status]}
    </span>
  );
}

const TIER_LABEL: Record<AssumptionTier, string> = {
  auto: 'Checked automatically',
  source: 'Needs a data source',
  manual: 'Confirmed by a person',
};

export function TierBadge({ tier }: { tier: AssumptionTier }) {
  return <span className={`tier tier-${tier}`}>{TIER_LABEL[tier]}</span>;
}

export function Avatar({ accountId, size = 24 }: { accountId?: string; size?: number }) {
  const name = personName(accountId);
  return (
    <span className="avatar" style={{ width: size, height: size, background: avatarColour(accountId ?? name), fontSize: size * 0.42 }} title={name} aria-label={name}>
      {initials(name)}
    </span>
  );
}

export function Skeleton({ width = '100%', height = 16, radius }: { width?: number | string; height?: number; radius?: number }) {
  return <span className="skeleton" style={{ display: 'block', width, height, borderRadius: radius }} />;
}

// ── Form fields ─────────────────────────────────────────────────────────────

interface FieldProps {
  label: string;
  help?: ReactNode;
  error?: string;
  required?: boolean;
  children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode;
}

export function Field({ label, help, error, required, children }: FieldProps) {
  const id = useId();
  const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {required && <span className="req" aria-hidden>*</span>}
      </label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <span className="field-error" id={`${id}-error`} role="alert">
          <AlertCircle size={14} /> {error}
        </span>
      ) : (
        help && (
          <span className="field-help" id={`${id}-help`}>
            {help}
          </span>
        )
      )}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" className="toggle" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />;
}

// ── Tabs with a sliding indicator ───────────────────────────────────────────

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: Array<{ value: T; label: string; count?: number }> }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button key={item.value} role="tab" className="tab" aria-selected={value === item.value} onClick={() => onChange(item.value)}>
          {item.label}
          {item.count !== undefined && <span className="count tabular">{item.count}</span>}
          {value === item.value && <motion.span layoutId="tab-indicator" className="tab-indicator" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
        </button>
      ))}
    </div>
  );
}

// ── Dialog and sheet ────────────────────────────────────────────────────────

/** Panels size their iframe to content; reserve room while an overlay is open. */
function useOverlayOpen() {
  useEffect(() => {
    document.body.classList.add('overlay-open');
    return () => document.body.classList.remove('overlay-open');
  }, []);
}

function useEscape(onClose: () => void) {
  useOverlayOpen();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
}

function useFocusTrap<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first = node?.querySelector<HTMLElement>('input, textarea, select, button:not([data-close])');
    first?.focus();
    return () => previous?.focus?.();
  }, []);
  return ref;
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  /** Fill the page instead of floating over it: for a frame that is already a Jira modal. */
  inline?: boolean;
}

export function Dialog({ open, ...props }: DialogProps) {
  return <AnimatePresence>{open && <DialogInner {...props} />}</AnimatePresence>;
}

function DialogInner({ onClose, title, subtitle, children, footer, wide, inline }: Omit<DialogProps, 'open'>) {
  useEscape(onClose);
  const ref = useFocusTrap<HTMLDivElement>();
  if (inline) {
    // Jira's modal already shows the title and a close button.
    return (
      <div ref={ref} role="dialog" aria-label={typeof title === 'string' ? title : undefined} className="dialog dialog-inline">
        {subtitle && <div className="dialog-head subtle">{subtitle}</div>}
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    );
  }
  return (
    <>
      <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        className={`dialog ${wide ? 'dialog-wide' : ''}`}
        initial={{ opacity: 0, y: 16, x: '-50%', scale: 0.98 }}
        animate={{ opacity: 1, y: 0, x: '-50%', scale: 1 }}
        exit={{ opacity: 0, y: 8, x: '-50%', scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      >
        <div className="dialog-head spread">
          <div className="stack gap-4">
            <h2 className="h2">{title}</h2>
            {subtitle && <div className="subtle">{subtitle}</div>}
          </div>
          <Button variant="subtle" iconOnly icon={<X />} onClick={onClose} aria-label="Close" data-close />
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </motion.div>
    </>
  );
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  return (
    <AnimatePresence>
      {open && <SheetInner onClose={onClose} label={label}>{children}</SheetInner>}
    </AnimatePresence>
  );
}

function SheetInner({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  useEscape(onClose);
  return (
    <>
      <motion.div className="scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="sheet"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 40 }}
      >
        {children}
      </motion.aside>
    </>
  );
}

// ── Toasts ──────────────────────────────────────────────────────────────────

type Tone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: Tone;
  text: string;
}

const ToastContext = createContext<(text: string, tone?: Tone) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { id, tone, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toast-region" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} className="toast" initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }} transition={{ type: 'spring', stiffness: 500, damping: 36 }}>
              {t.tone === 'success' ? <CheckCircle2 color="#4bce97" /> : t.tone === 'error' ? <AlertCircle color="#f87168" /> : <Info color="#85b8ff" />}
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
