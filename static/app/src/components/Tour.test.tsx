import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TourState } from '../api/types';
import { Tour } from './Tour';

const tour: TourState = {
  project: 'SHOP',
  issues: { incident: 'SHOP-1', mobile1: 'SHOP-2', mobile2: 'SHOP-3', dataTeam: 'SHOP-4' },
  fences: ['FENCE-1'],
  createdAt: '2026-12-19T00:00:00Z',
  steps: { contradiction: 'SHOP-5' },
};

describe('Tour', () => {
  it('offers admins the sample workspace on an empty site', () => {
    render(<Tour setup={{ isAdmin: true, projects: [{ key: 'SHOP', name: 'Shop' }], tour: null }} onChanged={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Load the sample workspace' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /project/i })).toBeTruthy();
  });

  it('offers to create a project when there is none', () => {
    render(<Tour setup={{ isAdmin: true, projects: [], tour: null }} onChanged={vi.fn()} />);
    expect(screen.getByText(/will create a small demo project/)).toBeTruthy();
  });

  it('shows nothing to people who are not admins before the tour exists', () => {
    const { container } = render(<Tour setup={{ isAdmin: false, projects: [], tour: null }} onChanged={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('marks finished steps and offers only the next one', () => {
    render(<Tour setup={{ isAdmin: true, projects: [], tour }} onChanged={vi.fn()} />);
    expect(screen.getByText(/Chesterton comments on it with the precedent/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open SHOP-5' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Do it' })).toHaveLength(1);
    expect(screen.getByText(/Adds a third mobile-client work item to SHOP/)).toBeTruthy();
    expect(screen.getByText(/Moves SHOP-4 to Done/)).toBeTruthy();
  });

  it('hides once dismissed', () => {
    const { container } = render(<Tour setup={{ isAdmin: true, projects: [], tour: { ...tour, dismissed: true } }} onChanged={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});
