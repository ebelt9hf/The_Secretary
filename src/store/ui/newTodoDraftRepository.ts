// window.SecretaryUI.newTodoDraft (js/app-state.js). Owner and keys: development/migration/3.4-contract.md.
import { createRepositoryStore } from '../createRepositoryStore';

export const newTodoDraftRepository = createRepositoryStore(() => window.SecretaryUI.newTodoDraft);
