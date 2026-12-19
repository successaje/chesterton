import { rememberNames } from '../lib/format';
import type { Api, ApiError, ApiName, Fence, FenceDraft, FenceMatch, Result } from './types';

/** Thrown for resolver errors, carrying field-level validation messages. */
export class ApiFailure extends Error {
  constructor(public readonly error: ApiError) {
    super(error.message);
    this.name = 'ApiFailure';
  }
}

export interface Context {
  moduleKey: string;
  accountId?: string;
  issueKey?: string;
  siteUrl?: string;
  colorMode?: 'light' | 'dark';
  /** The app's UUID, for the MCP endpoint. */
  appId?: string;
  /** Set when this frame is a Jira modal the work item panel opened. */
  modal?: PanelModal;
  mock: boolean;
}

/**
 * What the work item panel opens in a Jira modal. Jira sizes the panel's frame
 * to its content, so a dialog drawn inside the panel gets squeezed; a modal
 * gets the whole screen.
 */
export type PanelModal =
  | { kind: 'wizard'; fence?: Fence; draft?: FenceDraft }
  | { kind: 'fence'; fenceId: string }
  | { kind: 'override'; match: FenceMatch };

/** What a panel modal tells the panel when it closes. */
export interface PanelModalResult {
  /** Something changed: reload the panel. */
  saved?: boolean;
  /** An override was recorded for this fence. */
  overridden?: string;
}

/** Opens a Jira modal on Forge. Returns false in the local preview, where the caller shows its own dialog. */
export async function openPanelModal(
  modal: PanelModal,
  title: string,
  onClose: (payload?: PanelModalResult) => void,
  size: 'small' | 'large' = 'large',
): Promise<boolean> {
  if (!inForge()) return false;
  const { Modal } = await import('@forge/bridge');
  await new Modal({ size, title, context: modal, onClose }).open();
  return true;
}

/** Closes the Jira modal this frame is in, telling the panel what happened. */
export async function closePanelModal(payload?: PanelModalResult): Promise<void> {
  const { view } = await import('@forge/bridge');
  await view.close(payload);
}

/** True inside a Forge Custom UI iframe. */
export function inForge(): boolean {
  return typeof window !== 'undefined' && window.self !== window.top && !new URLSearchParams(window.location.search).has('mock');
}

let mockImpl: typeof import('./mock') | undefined;

export async function call<N extends ApiName>(name: N, payload: Api[N][0] = {} as Api[N][0]): Promise<Api[N][1]> {
  let result: Result<Api[N][1]>;
  if (inForge()) {
    const { invoke } = await import('@forge/bridge');
    result = (await invoke(name, payload as Record<string, unknown>)) as Result<Api[N][1]>;
  } else {
    mockImpl ??= await import('./mock');
    result = await mockImpl.mockCall(name, payload);
  }
  if (!result.ok) throw new ApiFailure(result.error);
  // Responses that show people carry their display names.
  const people = (result.data as { people?: unknown } | null)?.people;
  if (people && typeof people === 'object') rememberNames(people as Record<string, string>);
  return result.data;
}

export async function getContext(): Promise<Context> {
  if (!inForge()) {
    const params = new URLSearchParams(window.location.search);
    return {
      moduleKey: params.get('module') ?? 'chesterton-home',
      accountId: 'demo-user',
      issueKey: params.get('issue') ?? 'SHOP-142',
      siteUrl: 'https://acme.atlassian.net',
      appId: '<your-app-id>',
      mock: true,
    };
  }
  const { view } = await import('@forge/bridge');
  const ctx = (await view.getContext()) as {
    moduleKey: string;
    accountId?: string;
    siteUrl?: string;
    localId?: string;
    theme?: { colorMode?: 'light' | 'dark' };
    extension?: { issue?: { key?: string }; modal?: PanelModal };
  };
  return {
    moduleKey: ctx.moduleKey,
    accountId: ctx.accountId,
    issueKey: ctx.extension?.issue?.key,
    modal: ctx.extension?.modal,
    siteUrl: ctx.siteUrl,
    colorMode: ctx.theme?.colorMode,
    // localId looks like ari:cloud:ecosystem::extension/<appId>/<envId>/static/<moduleKey>
    appId: /extension\/([0-9a-f-]{36})\//.exec(ctx.localId ?? '')?.[1],
    mock: false,
  };
}

/** Opens a Jira page in a new tab (Forge router, or window.open in preview mode). */
export async function openJiraPage(path: string, siteUrl?: string): Promise<void> {
  if (inForge()) {
    const { router } = await import('@forge/bridge');
    await router.open(path);
  } else {
    window.open(`${siteUrl ?? ''}${path}`, '_blank', 'noopener');
  }
}

/** Opens a work item in Jira (or a new tab in preview mode). */
export async function openIssue(key: string, siteUrl?: string): Promise<void> {
  if (inForge()) {
    const { router } = await import('@forge/bridge');
    await router.open(`/browse/${key}`);
  } else {
    window.open(`${siteUrl ?? ''}/browse/${key}`, '_blank', 'noopener');
  }
}
