import { createExternalStore } from './createExternalStore';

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

const store = createExternalStore<MigrationProgressState>({ ...INITIAL_STATE });

export function openMigrationProgress(
  title?: string,
  initialMsg?: string,
): MigrationProgressHandle {
  store.setState({
    visible: true,
    title: String(title || ''),
    message: String(initialMsg || ''),
    pct: 0,
  });

  return {
    update(msg?: string | null, pct?: number) {
      const cleanPct = Math.max(0, Math.min(100, Math.round(pct || 0)));
      store.setState((prev) => ({
        ...prev,
        message: msg ? String(msg) : prev.message,
        pct: cleanPct,
      }));
    },
    close() {
      if (!store.getState().visible) return;
      store.patchState({ visible: false });
    },
  };
}

export function resetMigrationProgressStore(): void {
  store.setState({ ...INITIAL_STATE });
}

export const useMigrationProgressState = store.useStore;
