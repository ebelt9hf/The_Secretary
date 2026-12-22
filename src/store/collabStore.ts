import { flushSync } from 'react-dom';
import { createExternalStore } from './createExternalStore';
import type {
  CollabBridgeApi,
  CollabMeViewState,
  CollabOrgViewState,
  CollabRegisterViewState,
  CollabViewMode,
} from '../types/secretary';

export type DecisionsExportFormat = 'md' | 'json' | 'csv';

export interface HighlightedDecisionState {
  id: string;
  nonce: number;
}

export interface CollabState {
  activeView: CollabViewMode;
  renderCount: number;
  meViewState: CollabMeViewState | null;
  orgViewState: CollabOrgViewState | null;
  registerViewState: CollabRegisterViewState | null;
  exportFormat: DecisionsExportFormat;
  highlightedDecision: HighlightedDecisionState | null;
}

const store = createExternalStore<CollabState>({
  activeView: 'org',
  renderCount: 0,
  meViewState: null,
  orgViewState: null,
  registerViewState: null,
  exportFormat: 'md',
  highlightedDecision: null,
});

let teamPanelElement: HTMLDivElement | null = null;
let collabLayoutHostElement: HTMLDivElement | null = null;
let unifiedToolbarElement: HTMLDivElement | null = null;
let highlightDecisionNonce = 0;

export function registerTeamPanelElement(el: HTMLDivElement | null): void {
  teamPanelElement = el;
}

export function getTeamPanelElement(): HTMLDivElement | null {
  return teamPanelElement;
}

export function registerCollabLayoutHostElement(el: HTMLDivElement | null): void {
  collabLayoutHostElement = el;
}

export function getCollabLayoutHostElement(): HTMLDivElement | null {
  return collabLayoutHostElement;
}

export function registerUnifiedToolbarElement(el: HTMLDivElement | null): void {
  unifiedToolbarElement = el;
}

export function getRegisterUnifiedToolbarElement(): HTMLDivElement | null {
  return unifiedToolbarElement;
}

export const getCollabStateSnapshot = store.getState;

export function setDecisionsExportFormat(exportFormat: DecisionsExportFormat): void {
  store.patchState({ exportFormat });
}

export function getDecisionsExportFormat(): DecisionsExportFormat {
  return store.getState().exportFormat;
}

export function useDecisionsExportFormat(): DecisionsExportFormat {
  return store.useSelector((s) => s.exportFormat);
}

export function highlightDecisionInStore(id: string): void {
  highlightDecisionNonce += 1;
  store.patchState({
    highlightedDecision: { id, nonce: highlightDecisionNonce },
  });
}

export function clearHighlightedDecisionInStore(id?: string): void {
  const current = store.getState().highlightedDecision;
  if (!current) return;
  if (id && current.id !== id) return;
  store.patchState({ highlightedDecision: null });
}

export function useHighlightedDecision(): HighlightedDecisionState | null {
  return store.useSelector((s) => s.highlightedDecision);
}

export function syncCollabViewStore(view: CollabViewMode): void {
  store.patchState({
    activeView: view || 'org',
    renderCount: store.getState().renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
  });
}

export function syncCollabMeViewStore(meViewState: CollabMeViewState): void {
  store.patchState({
    activeView: 'me',
    renderCount: store.getState().renderCount + 1,
    meViewState,
    orgViewState: null,
    registerViewState: null,
  });
}

export function syncCollabOrgViewStore(orgViewState: CollabOrgViewState): void {
  store.patchState({
    activeView: 'org',
    renderCount: store.getState().renderCount + 1,
    meViewState: null,
    orgViewState,
    registerViewState: null,
  });
}

export function syncCollabRegisterViewStore(registerViewState: CollabRegisterViewState): void {
  store.patchState({
    activeView: 'registry',
    renderCount: store.getState().renderCount + 1,
    meViewState: null,
    orgViewState: null,
    registerViewState,
  });
}

export function resetCollabStore(): void {
  teamPanelElement = null;
  collabLayoutHostElement = null;
  unifiedToolbarElement = null;
  store.setState({
    activeView: 'org',
    renderCount: 0,
    meViewState: null,
    orgViewState: null,
    registerViewState: null,
    exportFormat: 'md',
    highlightedDecision: null,
  });
}

export const useCollabState = store.useStore;

function clearImperativeHostIfTransitioningToReact(): void {
  const prev = getCollabStateSnapshot();
  if (!prev.meViewState && !prev.orgViewState && !prev.registerViewState) {
    const host = collabLayoutHostElement ?? document.getElementById('collab-team-layout-host');
    if (host) {
      host.innerHTML = '';
    }
  }
}

function syncCollabWithFlush(view: CollabViewMode): HTMLElement | null {
  try {
    flushSync(() => {
      syncCollabViewStore(view);
    });
  } catch {
    syncCollabViewStore(view);
  }
  return collabLayoutHostElement ?? document.getElementById('collab-team-layout-host');
}

function syncCollabMeWithFlush(state: CollabMeViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabMeViewStore(state);
    });
  } catch {
    syncCollabMeViewStore(state);
  }
}

function syncCollabOrgWithFlush(state: CollabOrgViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabOrgViewStore(state);
    });
  } catch {
    syncCollabOrgViewStore(state);
  }
}

function syncCollabRegisterWithFlush(state: CollabRegisterViewState): void {
  clearImperativeHostIfTransitioningToReact();
  try {
    flushSync(() => {
      syncCollabRegisterViewStore(state);
    });
  } catch {
    syncCollabRegisterViewStore(state);
  }
}

export const collabStoreBridge: CollabBridgeApi = {
  syncView: syncCollabWithFlush,
  syncMeView: syncCollabMeWithFlush,
  syncOrgView: syncCollabOrgWithFlush,
  syncRegisterView: syncCollabRegisterWithFlush,
};
