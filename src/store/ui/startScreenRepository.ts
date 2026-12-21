// window.SecretaryUI.startScreen (js/app-state.js). Owner and keys: development/migration/3.5-contract.md.
import { createRepositoryStore } from '../createRepositoryStore';

export const startScreenRepository = createRepositoryStore(() => window.SecretaryUI.startScreen);
