import { createExternalStore } from './createExternalStore';

export interface SystemDialogOptions {
  title?: string;
  isDanger?: boolean;
  message?: string;
  cancelLabel?: string;
  cancelTooltip?: string;
  confirmLabel?: string;
  confirmTooltip?: string;
  discardLabel?: string;
  saveLabel?: string;
  okLabel?: string;
  okTooltip?: string;
  zIndex?: string | number;
}

export interface ConfirmDialogRequest {
  id: number;
  kind: 'confirm';
  message: string;
  options: SystemDialogOptions;
  resolve: (value: boolean) => void;
}

export interface PromptDialogRequest {
  id: number;
  kind: 'prompt';
  message: string;
  defaultValue: string;
  options: SystemDialogOptions;
  resolve: (value: string | null) => void;
}

export interface AlertDialogRequest {
  id: number;
  kind: 'alert';
  message: string;
  options: SystemDialogOptions;
  resolve: () => void;
}

export type UnsavedChangesChoice = 'cancel' | 'discard' | 'save';

export interface UnsavedChangesDialogRequest {
  id: number;
  kind: 'unsavedChanges';
  message: string;
  options: SystemDialogOptions;
  resolve: (value: UnsavedChangesChoice) => void;
}

export interface DialogChoice {
  value: string;
  label: string;
  description?: string;
  isDanger?: boolean;
}

export interface ChoiceDialogRequest {
  id: number;
  kind: 'choice';
  message: string;
  choices: DialogChoice[];
  options: SystemDialogOptions;
  resolve: (value: string | null) => void;
}

export type ActiveDialogRequest =
  | ConfirmDialogRequest
  | PromptDialogRequest
  | AlertDialogRequest
  | UnsavedChangesDialogRequest
  | ChoiceDialogRequest;

const store = createExternalStore<{ queue: ActiveDialogRequest[] }>({ queue: [] });
const activeLegacyDialogOverlays = new Set<HTMLElement>();
let nextId = 1;
let activeBlockingOverlayCount = 0;

export function acquireBlockingDialogOverlay(): () => void {
  activeBlockingOverlayCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeBlockingOverlayCount = Math.max(0, activeBlockingOverlayCount - 1);
  };
}

export function hasActiveDialog(): boolean {
  return store.getState().queue.length > 0 || activeBlockingOverlayCount > 0;
}

export function registerLegacyDialogOverlay(el: HTMLElement | null): void {
  if (el) activeLegacyDialogOverlays.add(el);
}

export function unregisterLegacyDialogOverlay(el: HTMLElement | null): void {
  if (el) activeLegacyDialogOverlays.delete(el);
}

export function hasActiveDialog(): boolean {
  return store.getState().queue.length > 0 || activeLegacyDialogOverlays.size > 0;
}

function enqueue<T extends ActiveDialogRequest>(req: T): void {
  store.setState((prev) => ({ queue: [...prev.queue, req] }));
}

export function openConfirmDialog(
  message: string,
  options: SystemDialogOptions = {},
): Promise<boolean> {
  return new Promise((resolve) => {
    enqueue({
      id: nextId++,
      kind: 'confirm',
      message: String(message ?? ''),
      options: options || {},
      resolve,
    });
  });
}

export function openPromptDialog(
  message: string,
  defaultValue = '',
  options: SystemDialogOptions = {},
): Promise<string | null> {
  return new Promise((resolve) => {
    enqueue({
      id: nextId++,
      kind: 'prompt',
      message: String(message ?? ''),
      defaultValue: String(defaultValue ?? ''),
      options: options || {},
      resolve,
    });
  });
}

export function openAlertDialog(
  message: string,
  options: SystemDialogOptions = {},
): Promise<void> {
  return new Promise((resolve) => {
    enqueue({
      id: nextId++,
      kind: 'alert',
      message: String(message ?? ''),
      options: options || {},
      resolve,
    });
  });
}

export function openUnsavedChangesDialog(
  options: SystemDialogOptions = {},
): Promise<UnsavedChangesChoice> {
  return new Promise((resolve) => {
    enqueue({
      id: nextId++,
      kind: 'unsavedChanges',
      message: String(options?.message ?? ''),
      options: options || {},
      resolve,
    });
  });
}

/** The first choice is the default. Resolves to null if the dialog is cancelled. */
export function openChoiceDialog(
  message: string,
  choices: DialogChoice[],
  options: SystemDialogOptions = {},
): Promise<string | null> {
  return new Promise((resolve) => {
    enqueue({ id: nextId++, kind: 'choice', message, choices, options, resolve });
  });
}

export function resolveActiveDialog(
  value?: boolean | string | null,
  expectedId?: number,
): void {
  const queue = store.getState().queue;
  if (queue.length === 0) return;
  const active = queue[0];
  if (expectedId !== undefined && active.id !== expectedId) return;

  store.setState({ queue: queue.slice(1) });

  if (active.kind === 'confirm') {
    active.resolve(Boolean(value));
  } else if (active.kind === 'prompt' || active.kind === 'choice') {
    active.resolve(typeof value === 'string' ? value : null);
  } else if (active.kind === 'unsavedChanges') {
    const choice: UnsavedChangesChoice =
      value === 'discard' || value === 'save' ? value : 'cancel';
    active.resolve(choice);
  } else {
    active.resolve();
  }
}

export function resetDialogStore(): void {
  activeLegacyDialogOverlays.clear();
  activeBlockingOverlayCount = 0;
  store.setState({ queue: [] });
}

export function useActiveDialog(): ActiveDialogRequest | null {
  return store.useSelector((s) => s.queue[0] ?? null);
}
