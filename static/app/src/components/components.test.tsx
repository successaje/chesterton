import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Fence } from '../api/types';
import { FenceCard, health } from './fence';
import { FenceWizard } from './FenceWizard';
import { ToastProvider } from './ui';

const fence: Fence = {
  id: 'f1',
  key: 'FENCE-3',
  title: 'REST for the mobile API',
  statement: 'The mobile API stays REST.',
  rationale: 'GraphQL adds a gateway two clients do not justify.',
  rejectedAlternatives: ['GraphQL'],
  status: 'under_review',
  ownerAccountId: 'acc-sam',
  origin: { kind: 'manual' },
  scope: {},
  guards: [],
  assumptions: [
    {
      id: 'a1',
      text: 'Fewer than three mobile clients',
      tier: 'auto',
      role: 'condition',
      check: { type: 'jql_count', jql: 'labels = mobile-client', op: '<', value: 3 },
      lastEvaluation: { state: 'broken', observed: '3 work items match (needs < 3)', checkedAt: new Date().toISOString() },
    },
  ],
  linkedIssues: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('FenceCard', () => {
  it('shows the key, title, status and what broke', () => {
    const onOpen = vi.fn();
    render(<FenceCard fence={fence} onOpen={onOpen} />);
    expect(screen.getByText('FENCE-3')).toBeInTheDocument();
    expect(screen.getByText('REST for the mobile API')).toBeInTheDocument();
    expect(screen.getByText('Under review')).toBeInTheDocument();
    expect(screen.getByText('3 work items match (needs < 3)')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: /FENCE-3/ }), { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledWith(fence);
  });

  it('measures health from assumptions that hold', () => {
    expect(health(fence)).toMatchObject({ holds: 0, total: 1 });
  });
});

describe('FenceWizard', () => {
  it('will not move past the first step without the essentials', async () => {
    render(
      <ToastProvider>
        <FenceWizard open onClose={() => undefined} onSaved={() => undefined} />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByText('Give it a short title')).toBeInTheDocument();
    expect(screen.getByText('Say what was decided')).toBeInTheDocument();
    expect(screen.getByText('Say why. This is what the next person needs.')).toBeInTheDocument();
  });

  it('compiles an assumption into a live check on step two', async () => {
    render(
      <ToastProvider>
        <FenceWizard open onClose={() => undefined} onSaved={() => undefined} />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText(/Title/), { target: { value: 'REST for mobile' } });
    fireEvent.change(screen.getByLabelText(/What was decided/), { target: { value: 'Stay on REST' } });
    fireEvent.change(screen.getByLabelText(/^Why/), { target: { value: 'Two clients' } });
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    fireEvent.change(await screen.findByLabelText('Assumption'), { target: { value: 'PAY-88 is not fixed yet' } });
    await waitFor(() => expect(screen.getByText('Checked automatically')).toBeInTheDocument(), { timeout: 3000 });
    await waitFor(() => expect(screen.getByText(/Right now:/)).toBeInTheDocument(), { timeout: 3000 });
  });
});
