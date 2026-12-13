import { useSyncExternalStore } from 'react';

export interface MigrationProgressState {
  visible: boolean;
  title: string;
  message: string;
  pct: number;
}

export interface MigrationProgressHandle {
  update: (msg?: string | null, pct?: number) => void;
  close: () => void;
}

const INITIAL_STATE: MigrationProgressState = {
  visible: false,
  title: '',
  message: '',
  pct: 0,
};

let currentState: MigrationProgressState = { ...INITIAL_STATE };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function openMigrationProgress(
  title?: string,
  initialMsg?: string,
): MigrationProgressHandle {
  currentState = {
    visible: true,
    title: String(title || ''),
    message: String(initialMsg || ''),
    pct: 0,
  };
  emit();

  return {
    update(msg?: string | null, pct?: number) {
      const cleanPct = Math.max(0, Math.min(100, Math.round(pct || 0)));
      currentState = {
        ...currentState,
        message: msg ? String(msg) : currentState.message,
        pct: cleanPct,
      };
      emit();
    },
    close() {
      if (!currentState.visible) return;
      currentState = {
        ...currentState,
        visible: false,
      };
      emit();
    },
  };
}

export function resetMigrationProgressStore(): void {
  currentState = { ...INITIAL_STATE };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MigrationProgressState {
  return currentState;
}

export function useMigrationProgressState(): MigrationProgressState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
