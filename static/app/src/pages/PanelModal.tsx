import { useState } from 'react';
import { closePanelModal, type Context, type PanelModal as Modal } from '../api/client';
import type { Fence } from '../api/types';
import { FenceDetail } from '../components/FenceDetail';
import { FenceWizard } from '../components/FenceWizard';
import { OverrideDialog } from './IssuePanel';

/**
 * A Jira modal opened by the work item panel. It fills the modal and closes
 * it when done, telling the panel whether to reload.
 */
export function PanelModal({ ctx, modal }: { ctx: Context; modal: Modal }) {
  const [editing, setEditing] = useState<Fence>();
  const [changed, setChanged] = useState(false);
  const close = () => void closePanelModal(changed ? { saved: true } : undefined);

  if (modal.kind === 'wizard' || editing) {
    const fence = editing ?? (modal.kind === 'wizard' ? modal.fence : undefined);
    return (
      <FenceWizard
        open
        inline
        fence={fence}
        draft={modal.kind === 'wizard' ? modal.draft : undefined}
        issueKey={ctx.issueKey}
        onClose={close}
        onSaved={() => void closePanelModal({ saved: true })}
      />
    );
  }
  if (modal.kind === 'override') {
    return (
      <OverrideDialog
        inline
        match={modal.match}
        issueKey={ctx.issueKey ?? ''}
        onClose={close}
        onDone={() => void closePanelModal({ overridden: modal.match.fence.id })}
      />
    );
  }
  return (
    <div className="panel-modal-fence">
      <FenceDetail fenceId={modal.fenceId} siteUrl={ctx.siteUrl} onClose={close} onChanged={() => setChanged(true)} onEdit={setEditing} hideClose />
    </div>
  );
}
