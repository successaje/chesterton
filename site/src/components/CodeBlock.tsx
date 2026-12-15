import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { CheckIcon, CopyIcon } from './Icons';

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const area = document.createElement('textarea');
      area.value = code;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="codeblock">
      <pre>
        <code>
          <span className="codeblock-prompt" aria-hidden="true">
            ${' '}
          </span>
          {code}
        </code>
      </pre>
      <button
        type="button"
        className="codeblock-copy"
        onClick={copy}
        aria-label={copied ? 'Copied' : `Copy ${label ?? 'command'}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={copied ? 'y' : 'n'}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.15 }}
          >
            {copied ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
          </motion.span>
        </AnimatePresence>
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied to clipboard' : ''}
      </span>
    </div>
  );
}
