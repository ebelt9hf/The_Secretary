import { useSyncExternalStore } from 'react';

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

let queue: ActiveDialogRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function enqueue<T extends ActiveDialogRequest>(req: T): void {
  queue = [...queue, req];
  emit();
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
  if (queue.length === 0) return;
  const active = queue[0];
  if (expectedId !== undefined && active.id !== expectedId) return;

  queue = queue.slice(1);
  emit();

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
  queue = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ActiveDialogRequest | null {
  return queue[0] ?? null;
}

export function useActiveDialog(): ActiveDialogRequest | null {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
