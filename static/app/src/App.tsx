import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { closePanelModal, getContext, type Context } from './api/client';
import { FenceWizard } from './components/FenceWizard';
import { ToastProvider } from './components/ui';
import { Home } from './pages/Home';
import { IssuePanel } from './pages/IssuePanel';
import { Settings } from './pages/Settings';
import { Post } from './illustrations/Post';

/** Picks the surface from the Forge module that rendered us. */
export function App() {
  const [ctx, setCtx] = useState<Context>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    getContext()
      .then((c) => {
        setCtx(c);
        document.body.classList.toggle('panel', c.moduleKey === 'chesterton-issue-panel' && !c.modal);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) {
    return (
      <div className="empty">
        <Post mood="alert" size={80} />
        <strong>Chesterton could not start</strong>
        <span className="subtle">{error}</span>
      </div>
    );
  }
  if (!ctx) return null;

  // Respect the OS "reduce motion" setting; `?still` turns motion off for screenshots.
  const still = new URLSearchParams(window.location.search).has('still');
  return (
    <MotionConfig reducedMotion={still ? 'always' : 'user'}>
      <ToastProvider>
        {ctx.modal?.kind === 'wizard' ? (
          <FenceWizard
            open
            inline
            fence={ctx.modal.fence}
            draft={ctx.modal.draft}
            issueKey={ctx.issueKey}
            onClose={() => void closePanelModal()}
            onSaved={() => void closePanelModal({ saved: true })}
          />
        ) : ctx.moduleKey === 'chesterton-issue-panel' ? (
          <IssuePanel ctx={ctx} />
        ) : ctx.moduleKey === 'chesterton-settings' ? (
          <Settings ctx={ctx} />
        ) : (
          <Home ctx={ctx} />
        )}
      </ToastProvider>
    </MotionConfig>
  );
}
