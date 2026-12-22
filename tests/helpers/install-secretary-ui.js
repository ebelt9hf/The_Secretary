// Import this for components that render from `window.SecretaryUI` in tests that do not load
// appState.ts directly.
import { installSecretaryUiOnly } from '../../src/modules/appState';

if (!globalThis.SecretaryUI) {
  installSecretaryUiOnly();
}
