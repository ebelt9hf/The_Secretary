import { installPopoverManager } from '../../src/modules/popoverManager';
import { installPwaManager } from '../../src/modules/pwaManager';

export interface EsModuleShimEntry {
  legacyPath: string;
  migratedPath: string;
  install: () => void;
}

export const ES_MODULE_SHIMS: EsModuleShimEntry[] = [
  {
    legacyPath: 'js/app-popover-manager.js',
    migratedPath: 'src/modules/popoverManager.ts',
    install: () => {
      installPopoverManager();
    },
  },
  {
    legacyPath: 'js/app-pwa.js',
    migratedPath: 'src/modules/pwaManager.ts',
    install: () => {
      installPwaManager();
    },
  },
];
