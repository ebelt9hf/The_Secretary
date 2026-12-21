// window.SecretaryUI.cloudSync (js/app-state.js). Owner and keys: development/migration/3.5-contract.md.
import { createRepositoryStore } from '../createRepositoryStore';

export const cloudSyncRepository = createRepositoryStore(() => window.SecretaryUI.cloudSync);
