// Types are shared with the Forge backend; these imports are erased at build time.
export type {
  Assumption,
  AssumptionRole,
  AssumptionTier,
  Check,
  Confirmation,
  Evaluation,
  EvaluationState,
  Fence,
  FenceEvent,
  FenceScope,
  FenceStatus,
  GuardRule,
} from '../../../../src/core/types';
export type { FenceInput } from '../../../../src/core/validate';
export type { Forecast } from '../../../../src/core/weather';
export type { FenceMatch } from '../../../../src/core/matcher';
export type { Proposal } from '../../../../src/core/compile';
export type { FenceDraft } from '../../../../src/core/incident';

import type { Fence, FenceEvent, Evaluation } from '../../../../src/core/types';
import type { FenceMatch } from '../../../../src/core/matcher';
import type { FenceDraft } from '../../../../src/core/incident';
import type { Forecast } from '../../../../src/core/weather';
import type { Proposal } from '../../../../src/core/compile';
import type { FenceInput } from '../../../../src/core/validate';

export interface Settings {
  commentOnContradiction: boolean;
  commentOnStatusChange: boolean;
  contradictionThreshold: number;
  suggestFromIncidents: boolean;
}

export interface WorkItem {
  key: string;
  title: string;
  description: string;
  project?: string;
  components: string[];
  labels: string[];
  issueType: string;
}

export interface DemoResult {
  issues: Record<string, string>;
  fences: string[];
  tryThis: string[];
}

export type TourStep = 'contradiction' | 'wakeUp' | 'clear';

export interface TourState {
  project: string;
  issues: Record<string, string>;
  fences: string[];
  createdAt: string;
  steps: Partial<Record<TourStep, string>>;
  dismissed?: boolean;
}

export interface ProjectSummary {
  key: string;
  name: string;
}

export interface SetupInfo {
  isAdmin: boolean;
  projects: ProjectSummary[];
  tour: TourState | null;
}

export interface GraphQueryInfo {
  name: string;
  description: string;
  params: Array<{ key: string; label: string; example: string }>;
  scopes: string[];
}

/** Every resolver the UI calls, with its payload and result. */
export interface Api {
  issuePanel: [
    Record<string, never>,
    { issueKey: string; work: WorkItem | null; attached: Array<{ fence: Fence; explanation: string }>; contradictions: FenceMatch[]; draft?: FenceDraft | null; people?: Record<string, string> },
  ];
  overview: [Record<string, never>, { weather: Forecast; fences: Fence[]; people?: Record<string, string> }];
  listFences: [{ statuses?: Fence['status'][] }, Fence[]];
  getFence: [{ id: string; refresh?: boolean }, { fence: Fence; events: FenceEvent[]; intact: boolean; people?: Record<string, string> }];
  createFence: [{ input: FenceInput; issueKey?: string }, Fence];
  updateFence: [{ id: string; input: FenceInput }, Fence];
  linkFence: [{ id: string; issueKey: string }, Fence];
  confirmAssumption: [{ id: string; assumptionId: string; answer: 'still_true' | 'no_longer_true'; note?: string }, Fence];
  retireFence: [{ id: string; reason: string }, Fence];
  supersedeFence: [{ id: string; by: string }, Fence];
  recordOverride: [{ id: string; where: string; reason: string }, FenceEvent];
  compileAssumption: [{ text: string }, Proposal];
  previewCheck: [{ check: import('../../../../src/core/types').Check }, { description: string; evaluation: Evaluation }];
  graphQueries: [Record<string, never>, { available: boolean; queries: GraphQueryInfo[] }];
  exportForRepository: [{ repository?: string }, unknown];
  getSettings: [Record<string, never>, Settings];
  saveSettings: [Partial<Settings>, Settings];
  seedDemo: [{ projectKey: string }, DemoResult];
  setup: [Record<string, never>, SetupInfo];
  tourStep: [{ step: TourStep }, TourState];
  dismissTour: [Record<string, never>, TourState | null];
  tourRecheck: [Record<string, never>, Api['overview'][1]];
  resetTour: [Record<string, never>, { deletedIssues: string[]; retiredIssues: string[]; deletedFences: string[] }];
}

export type ApiName = keyof Api;

export type ApiError = { kind: 'validation' | 'not_found' | 'error'; message: string; fields?: Record<string, string> };
export type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };
