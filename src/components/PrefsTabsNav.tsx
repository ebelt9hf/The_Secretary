import React, { useEffect } from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';
import type { PrefsTabId } from '../types/secretary';
import { setActivePrefsTabStore, useActivePrefsTab } from '../store/prefsStore';

interface PrefsTabDef {
  id: PrefsTabId;
  btnId: string;
  labelKey: string;
  defaultLabel: string;
  tooltipKey: string;
  defaultTooltip: string;
  icon: React.ReactNode;
}

const PREFS_TABS: PrefsTabDef[] = [
  {
    id: 'general',
    btnId: 'prefs-tab-general-btn',
    labelKey: 'prefs.tabGeneral',
    defaultLabel: 'User Settings',
    tooltipKey: 'prefs.tabGeneralTooltip',
    defaultTooltip: 'Open user account and preference settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    id: 'appearance',
    btnId: 'prefs-tab-appearance-btn',
    labelKey: 'prefs.tabAppearance',
    defaultLabel: 'Appearance',
    tooltipKey: 'prefs.tabAppearanceTooltip',
    defaultTooltip: 'Open appearance and theme settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="13.5" cy="6.5" r=".5" />
        <circle cx="17.5" cy="10.5" r=".5" />
        <circle cx="8.5" cy="7.5" r=".5" />
        <circle cx="6.5" cy="12.5" r=".5" />
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
      </svg>
    ),
  },
  {
    id: 'schedule',
    btnId: 'prefs-tab-schedule-btn',
    labelKey: 'prefs.tabSchedule',
    defaultLabel: 'Schedule',
    tooltipKey: 'prefs.tabScheduleTooltip',
    defaultTooltip: 'Open work schedule and calendar settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    id: 'ai',
    btnId: 'prefs-tab-ai-btn',
    labelKey: 'prefs.tabAi',
    defaultLabel: 'AI Assistant',
    tooltipKey: 'prefs.tabAiTooltip',
    defaultTooltip: 'Open AI assistant and model settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
      </svg>
    ),
  },
  {
    id: 'sync',
    btnId: 'prefs-tab-sync-btn',
    labelKey: 'prefs.tabCloudSync',
    defaultLabel: 'Cloud Sync & E2EE',
    tooltipKey: 'prefs.tabCloudSyncTooltip',
    defaultTooltip: 'Open cloud synchronization and encryption settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
        <rect x="8" y="14" width="8" height="6" rx="1" />
        <path d="M10 14v-2a2 2 0 1 1 4 0v2" />
      </svg>
    ),
  },
  {
    id: 'system',
    btnId: 'prefs-tab-system-btn',
    labelKey: 'prefs.tabSystem',
    defaultLabel: 'System',
    tooltipKey: 'prefs.tabSystemTooltip',
    defaultTooltip: 'Open system, storage, and maintenance settings',
    icon: (
      <svg className="app-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

/**
 * React Preferences Tab Navigation.
 * Portals into #prefs-tabs-bar unless `inline` is true (when rendered directly inside PrefsPanel).
 */
export function PrefsTabsNav({
  inline = false,
}: {
  inline?: boolean;
} = {}): React.ReactElement {
  const activeTab = useActivePrefsTab();
  const { t } = useI18n();

  useEffect(() => {
    window.__secretaryPrefsBridge = {
      setActiveTab: setActivePrefsTabStore,
    };

    return () => {
      delete window.__secretaryPrefsBridge;
    };
  }, []);

  const content = (
    <>
      {PREFS_TABS.map((tab) => {
        const isCurrent = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            className={`prefs-tab-btn${isCurrent ? ' active' : ''}`}
            id={tab.btnId}
            data-tab={tab.id}
            data-react-prefs-tab="true"
            role="tab"
            aria-selected={isCurrent}
            title={t(tab.tooltipKey, tab.defaultTooltip)}
            onClick={() => window.switchPrefsTab?.(tab.id)}
          >
            {tab.icon} <span>{t(tab.labelKey, tab.defaultLabel)}</span>
          </button>
        );
      })}
    </>
  );

  if (inline) {
    return content;
  }

  return (
    <PortalSlot targetId="prefs-tabs-bar" clearOnMount>
      {content}
    </PortalSlot>
  );
}
