// window.SecretaryUI.newNoteDraft (js/app-state.js). Owner and keys: development/migration/3.4-contract.md.
import { createRepositoryStore } from '../createRepositoryStore';

export const newNoteDraftRepository = createRepositoryStore(() => window.SecretaryUI.newNoteDraft);
