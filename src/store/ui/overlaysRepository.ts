// window.SecretaryUI.overlays (js/app-state.js). Owner and keys: development/migration/3.4-contract.md.
import { createRepositoryStore } from '../createRepositoryStore';

export const overlaysRepository = createRepositoryStore(() => window.SecretaryUI.overlays);
