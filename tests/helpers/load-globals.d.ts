export function readScriptWithCompanions(relPath: string): string;
export function loadScriptsIntoGlobal(relativePaths: string[]): void;
export function registerEsModuleShim(
  legacyRelPath: string,
  installer: () => void,
  migratedRelPath?: string | null,
): void;
