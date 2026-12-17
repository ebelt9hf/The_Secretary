import React, { useLayoutEffect, useMemo } from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { CalendarGuideTabId } from '../../types/secretary';
import {
  setCalendarGuideOpenStore,
  setCalendarGuideTabStore,
  syncCalendarFeedsStore,
  useCalendarSyncPrefsState,
} from '../../store/prefsStore';
import {
  AlertTriangleIcon,
  CalendarIcon,
  CloseIcon,
  CopyIcon,
  DocIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FolderIcon,
  InfoCircleIcon,
  MailIcon,
  PlayIcon,
  RefreshIcon,
} from '../ui/Icons';
import { TabBar, type TabBarItem } from '../ui/TabBar';
import { initHiddenDisplay, initReadOnly, initTextOnce } from '../ui/imperativeRefs';
import { PrefsSection, SettingRow } from '../ui/PrefsPrimitives';

const GUIDE_PORTAL_URLS: Record<CalendarGuideTabId, string> = {
  outlook: 'https://outlook.office.com/mail/options/calendar/SharedCalendars',
  google: 'https://calendar.google.com/calendar/r/settings',
  apple: 'https://www.icloud.com/calendar/',
};

const WORKING_DAY_OPTIONS = [
  { day: 1, key: 'setupWizard.dayMon', fallback: 'Mon', fullKey: 'setupWizard.dayMonFull' },
  { day: 2, key: 'setupWizard.dayTue', fallback: 'Tue', fullKey: 'setupWizard.dayTueFull' },
  { day: 3, key: 'setupWizard.dayWed', fallback: 'Wed', fullKey: 'setupWizard.dayWedFull' },
  { day: 4, key: 'setupWizard.dayThu', fallback: 'Thu', fullKey: 'setupWizard.dayThuFull' },
  { day: 5, key: 'setupWizard.dayFri', fallback: 'Fri', fullKey: 'setupWizard.dayFriFull' },
  { day: 6, key: 'setupWizard.daySat', fallback: 'Sat', fullKey: 'setupWizard.daySatFull' },
  { day: 0, key: 'setupWizard.daySun', fallback: 'Sun', fullKey: 'setupWizard.daySunFull' },
] as const;

interface WatchedFolderCardProps {
  badgeId: string;
  pathContainerId: string;
  pathDisplayId: string;
  copyBtnId: string;
  emptyNoticeId: string;
  changeBtnId: string;
  showFolderSummaryAndFileActions?: boolean;
}

/**
 * Shared Watched Folder card reused across Pane 2 (Local Sync Script)
 * and Pane 3 (External AI Agent Guidelines) inside Schedule Preferences.
 */
function WatchedFolderCard({
  badgeId,
  pathContainerId,
  pathDisplayId,
  copyBtnId,
  emptyNoticeId,
  changeBtnId,
  showFolderSummaryAndFileActions = false,
}: WatchedFolderCardProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <div
      style={{
        background: 'var(--card-bg-alt)',
        border: '1px solid var(--card-border)',
        borderRadius: '6px',
        padding: '12px',
        marginBottom: '10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '6px',
          flexWrap: 'wrap',
          gap: '6px',
        }}
      >
        <span
          style={{
            fontWeight: 600,
            fontSize: '0.83rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <FolderIcon size={14} />
          <span data-i18n="prefs.watchedFolderCardTitle">
            {t('prefs.watchedFolderCardTitle', 'Watched Folder Configuration')}
          </span>
        </span>
        <span
          id={badgeId}
          ref={initTextOnce(t('prefs.watchedFolderNotesDefault', 'Notes Folder (Default)'))}
          className="badge"
          style={{
            fontSize: '0.72rem',
            padding: '2px 6px',
            borderRadius: '4px',
            background: 'var(--bg-tag)',
            color: 'var(--accent)',
          }}
        />
      </div>

      <div
        id={pathContainerId}
        ref={initHiddenDisplay}
        style={{
          alignItems: 'stretch',
          width: '100%',
          border: '1px solid var(--card-border)',
          borderRadius: '6px',
          background: 'var(--card-bg)',
          overflow: 'hidden',
          marginBottom: '8px',
        }}
      >
        <div
          id={pathDisplayId}
          style={{
            flex: 1,
            fontFamily: "'Fira Code',monospace",
            fontSize: '0.76rem',
            padding: '7px 10px',
            color: 'var(--text)',
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            userSelect: 'all',
          }}
          title={t('prefs.observedFolderPathLabel', 'Observed folder path on your computer')}
          data-i18n-title="prefs.observedFolderPathLabel"
        />
        <button
          type="button"
          className="btn btn-secondary"
          id={copyBtnId}
          onClick={() => window.copyWatchedFolderPath?.()}
          style={{
            border: 'none',
            borderLeft: '1px solid var(--card-border)',
            borderRadius: 0,
            padding: '0 12px',
            fontSize: '0.74rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            whiteSpace: 'nowrap',
            background: 'var(--card-bg-alt)',
            flexShrink: 0,
            cursor: 'pointer',
          }}
          title={t('prefs.copyFolderPathTooltip', 'Copy observed folder path to clipboard')}
          data-i18n-title="prefs.copyFolderPathTooltip"
        >
          <CopyIcon size={12} style={{ verticalAlign: 'middle', marginRight: '2px' }} />
          <span data-i18n="prefs.copyFolderPathBtn">{t('prefs.copyFolderPathBtn', 'Copy Path')}</span>
        </button>
      </div>

      <div
        id={emptyNoticeId}
        ref={initHiddenDisplay}
        style={{
          padding: '8px 10px',
          background: 'var(--card-bg)',
          border: '1px dashed var(--warning, #e6a23c)',
          borderRadius: '4px',
          marginBottom: '8px',
          fontSize: '0.76rem',
          color: 'var(--text)',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        <AlertTriangleIcon size={13} style={{ color: '#e6a23c', verticalAlign: 'middle', marginRight: '4px' }} />
        <span data-i18n="prefs.noObservedFolderDesc">
          {t(
            'prefs.noObservedFolderDesc',
            'No observed folder configured. Select a folder to enable local calendar sync and external agent proposals.',
          )}
        </span>
      </div>

      {showFolderSummaryAndFileActions && (
        <>
          <div
            style={{
              fontFamily: "'Fira Code',monospace",
              fontSize: '0.82rem',
              color: 'var(--text)',
              fontWeight: 600,
              wordBreak: 'break-all',
              marginBottom: '4px',
            }}
            id="prefs-watched-folder-name"
            ref={initTextOnce(t('prefs.watchedFolderNotesDefault', 'Local Notes Folder'))}
          />
          <p
            id="prefs-watched-folder-desc"
            ref={initTextOnce(
              t(
                'prefs.watchedFolderNotesDesc',
                'In local mode, your notes folder is the default watched folder. Sync scripts and planner-proposals.json reside directly here.',
              ),
            )}
            style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 10px 0' }}
            data-i18n="prefs.watchedFolderNotesDesc"
          />
        </>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        <button
          type="button"
          className="btn btn-sm"
          id={changeBtnId}
          onClick={() => window.CalendarSyncService?.linkExternalAgentFolder?.()}
          title={t(
            'prefs.changeWatchedFolderTooltip',
            'Select a different local folder on your computer to watch for calendar proposals',
          )}
          data-i18n-title="prefs.changeWatchedFolderTooltip"
          style={{ fontSize: '0.74rem', padding: '3px 9px' }}
        >
          <FolderIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
          <span data-i18n="prefs.changeWatchedFolderBtn">
            {t('prefs.changeWatchedFolderBtn', 'Change Watched Folder')}
          </span>
        </button>

        {showFolderSummaryAndFileActions && (
          <>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              id="btn-reset-watched-folder"
              ref={initHiddenDisplay}
              onClick={() => window.CalendarSyncService?.resetWatchedFolderToDefault?.()}
              title={t(
                'prefs.resetWatchedFolderTooltip',
                'Revert to using your default local notes folder as the watched folder',
              )}
              data-i18n-title="prefs.resetWatchedFolderTooltip"
              style={{ fontSize: '0.74rem', padding: '3px 9px' }}
            >
              <span data-i18n="prefs.resetWatchedFolderBtn">
                {t('prefs.resetWatchedFolderBtn', 'Reset to Notes Folder')}
              </span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              id="btn-select-agent-file"
              onClick={() => window.CalendarSyncService?.selectExternalAgentFile?.()}
              title={t(
                'prefs.selectFileTooltip',
                'Select a planner-proposals.json or calendar .ics file directly',
              )}
              data-i18n-title="prefs.selectFileTooltip"
              style={{ fontSize: '0.74rem', padding: '3px 9px' }}
            >
              <DocIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.selectFileBtn">{t('prefs.selectFileBtn', 'Select File')}</span>
            </button>
            <input
              id="external-agent-file-picker"
              name="external-agent-file-picker"
              type="file"
              accept=".json,.ics"
              ref={initHiddenDisplay}
              onChange={(e) => window.CalendarSyncService?.handleFileInputChange?.(e)}
            />
          </>
        )}
      </div>

      {showFolderSummaryAndFileActions && (
        <div
          id="prefs-external-agent-linked-box"
          ref={initHiddenDisplay}
          style={{
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '8px',
            background: 'var(--card-bg)',
            border: '1px solid var(--accent)',
            borderRadius: '4px',
            padding: '4px 8px',
            fontSize: '0.73rem',
          }}
        >
          <span
            id="prefs-external-agent-linked-label"
            style={{
              fontFamily: "'Fira Code',monospace",
              fontWeight: 500,
              color: 'var(--text)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => window.CalendarSyncService?.disconnectExternalAgentFolder?.()}
            title={t('prefs.disconnectFolderTooltip', 'Disconnect linked external results folder')}
            data-i18n-title="prefs.disconnectFolderTooltip"
            style={{
              padding: '1px 6px',
              fontSize: '0.7rem',
              color: 'var(--danger)',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
            }}
          >
            <CloseIcon size={10} />
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Preferences Schedule & Calendar Sync section (`#prefs-sec-schedule`).
 */
export function PrefsScheduleSection(): React.ReactElement {
  const { t } = useI18n();
  const { feeds, guideOpen, guideTab } = useCalendarSyncPrefsState();

  useLayoutEffect(() => {
    window.__secretaryPrefsScheduleBridge = {
      syncCalendarFeeds: (nextFeeds, pendingCount) =>
        syncCalendarFeedsStore(nextFeeds, pendingCount),
      setGuideOpen: (isOpen) => setCalendarGuideOpenStore(isOpen),
      setGuideTab: (tab) => setCalendarGuideTabStore(tab),
    };

    return () => {
      delete window.__secretaryPrefsScheduleBridge;
    };
  }, []);

  const guideTabs: TabBarItem<CalendarGuideTabId>[] = useMemo(
    () => [
      {
        id: 'outlook',
        btnId: 'prefs-guide-tab-outlook',
        icon: <MailIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />,
        label: t('setupWizard.guideTabOutlook', 'Outlook'),
        tooltip: t('setupWizard.guideTabOutlookTooltip', 'Outlook Web instructions'),
      },
      {
        id: 'google',
        btnId: 'prefs-guide-tab-google',
        icon: <CalendarIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />,
        label: t('setupWizard.guideTabGoogle', 'Google Calendar'),
        tooltip: t('setupWizard.guideTabGoogleTooltip', 'Google Calendar instructions'),
      },
      {
        id: 'apple',
        btnId: 'prefs-guide-tab-apple',
        icon: <CalendarIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />,
        label: t('setupWizard.guideTabApple', 'Apple Calendar'),
        tooltip: t('setupWizard.guideTabAppleTooltip', 'Apple Calendar instructions'),
      },
    ],
    [t],
  );

  const openGuidePortal = (provider: CalendarGuideTabId): void => {
    if (typeof window.openCalendarProviderPortal === 'function') {
      window.openCalendarProviderPortal(provider);
      return;
    }
    window.open(GUIDE_PORTAL_URLS[provider] || GUIDE_PORTAL_URLS.outlook, '_blank', 'noopener,noreferrer');
  };

  return (
    <PrefsSection id="prefs-sec-schedule" title={t('prefs.workSchedule', 'Work Schedule')}>
      <SettingRow label={t('prefs.workStart', 'Work start')} htmlFor="prefs-work-start">
        <input
          id="prefs-work-start"
          name="prefs-work-start"
          type="time"
          className="prefs-input"
          style={{ maxWidth: '120px' }}
          defaultValue="09:00"
          onChange={() => window.prefsWorkTimeChanged?.()}
          title={t('setupWizard.workStartTooltip', 'Work day start time')}
        />
      </SettingRow>

      <SettingRow label={t('prefs.workEnd', 'Work end')} htmlFor="prefs-work-end">
        <input
          id="prefs-work-end"
          name="prefs-work-end"
          type="time"
          className="prefs-input"
          style={{ maxWidth: '120px' }}
          defaultValue="18:30"
          onChange={() => window.prefsWorkTimeChanged?.()}
          title={t('setupWizard.workEndTooltip', 'Work day end time')}
        />
      </SettingRow>

      <SettingRow
        label={t('setupWizard.workingDaysLabel', 'Working days')}
        labelId="prefs-working-days-label"
        labelAsSpan
      >
        <div
          style={{
            display: 'flex',
            gap: '.5rem',
            flexWrap: 'wrap',
            color: 'var(--text)',
            fontSize: '0.85rem',
          }}
        >
          {WORKING_DAY_OPTIONS.map(({ day, key, fallback, fullKey }) => (
            <label
              key={day}
              htmlFor={`pref-wd-${day}`}
              style={{ display: 'flex', alignItems: 'center', gap: '3px', cursor: 'pointer' }}
              title={t(fullKey, fallback)}
            >
              <input
                id={`pref-wd-${day}`}
                name={`pref-wd-${day}`}
                type="checkbox"
                defaultChecked={day >= 1 && day <= 5}
                onChange={() => window.prefsWorkingDaysChanged?.()}
                title={t(fullKey, fallback)}
              />{' '}
              {t(key, fallback)}
            </label>
          ))}
        </div>
      </SettingRow>

      <SettingRow
        label={t('prefs.defaultPlannerDuration', 'Default block duration')}
        labelId="prefs-default-duration-label"
        htmlFor="prefs-default-duration"
      >
        <select
          id="prefs-default-duration"
          name="prefs-default-duration"
          className="prefs-input"
          style={{ maxWidth: '120px' }}
          defaultValue="60"
          onChange={() => window.prefsDefaultDurationChanged?.()}
          title={t('prefs.defaultPlannerDuration', 'Default planned block duration')}
        >
          <option value="15">15 min</option>
          <option value="30">30 min</option>
          <option value="45">45 min</option>
          <option value="60">60 min</option>
          <option value="90">90 min</option>
          <option value="120">120 min</option>
        </select>
      </SettingRow>
      <small style={{ display: 'block', color: '#6b7280', marginTop: '.3rem' }}>
        {t(
          'prefs.workScheduleHint',
          'Used by the Planner to show unplanned time during work hours',
        )}
      </small>

      {/* Calendar Synchronization & Multi-Method Engine */}
      <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--card-border)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '6px',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <h4 style={{ margin: 0, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CalendarIcon size={15} />
            <span data-i18n="prefs.calendarSyncTitle">
              {t('prefs.calendarSyncTitle', 'Calendar Synchronization')}
            </span>
          </h4>
          <span
            id="prefs-local-proposals-status"
            ref={initTextOnce('0 proposals')}
            className="badge"
            style={{
              fontSize: '0.72rem',
              padding: '2px 8px',
              borderRadius: '4px',
              background: 'var(--bg-tag)',
              color: 'var(--text-muted)',
            }}
            title={t('prefs.statusProposalsTooltip', 'Status of planner-proposals.json')}
            data-i18n-title="prefs.statusProposalsTooltip"
          />
        </div>
        <p
          className="prefs-desc"
          style={{ color: 'var(--text-muted)', fontSize: '0.8rem', margin: '0 0 10px 0' }}
          data-i18n="prefs.calendarSyncDesc"
        >
          {t(
            'prefs.calendarSyncDesc',
            'Subscribe to external calendar feeds (Google, Apple, Outlook) or extract local calendar events into Planner proposals.',
          )}
        </p>

        {/* Method Selector Tabs */}
        <div
          className="prefs-sync-methods-bar"
          style={{
            display: 'flex',
            gap: '6px',
            marginBottom: '12px',
            borderBottom: '1px solid var(--card-border)',
            paddingBottom: '8px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="setup-wizard-tab-btn active"
            id="prefs-sync-tab-feeds"
            onClick={() => window.switchCalendarSyncTab?.('feeds')}
            title={t(
              'prefs.syncMethodFeedsTooltip',
              'Switch to external iCal and WebCal subscription feeds',
            )}
            data-i18n-title="prefs.syncMethodFeedsTooltip"
          >
            <CalendarIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
            <span data-i18n="prefs.syncMethodFeeds">
              {t('prefs.syncMethodFeeds', 'Subscribed Feeds (iCal / WebCal)')}
            </span>
          </button>
          <button
            type="button"
            className="setup-wizard-tab-btn"
            id="prefs-sync-tab-folder"
            onClick={() => window.switchCalendarSyncTab?.('folder')}
            title={t(
              'prefs.syncMethodFolderTooltip',
              'Configure a watched folder and local sync script (PowerShell or Bash)',
            )}
            data-i18n-title="prefs.syncMethodFolderTooltip"
          >
            <FolderIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
            <span data-i18n="prefs.syncMethodFolder">
              {t('prefs.syncMethodFolder', 'Watched Folder & Script')}
            </span>
          </button>
          <button
            type="button"
            className="setup-wizard-tab-btn"
            id="prefs-sync-tab-agent"
            onClick={() => window.switchCalendarSyncTab?.('agent')}
            title={t(
              'prefs.syncMethodAgentTooltip',
              'View guidelines for an external AI agent to extract Outlook meetings into the watched folder',
            )}
            data-i18n-title="prefs.syncMethodAgentTooltip"
          >
            <DocIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
            <span data-i18n="prefs.syncMethodAgent">
              {t('prefs.syncMethodAgent', 'External AI Agent (Outlook)')}
            </span>
          </button>
        </div>

        {/* Pane 1: Subscribed Feeds */}
        <div id="prefs-cal-pane-feeds" className="prefs-cal-pane" style={{ display: 'block' }}>
          <div
            id="prefs-calendar-feeds-list"
            style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}
          >
            {feeds.length === 0 ? (
              <div
                style={{
                  fontSize: '0.8rem',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                  padding: '6px 0',
                }}
              >
                {t('prefs.noFeedsConfigured', 'No subscribed calendar feeds configured yet.')}
              </div>
            ) : (
              feeds.map((feed) => {
                const syncTimeStr = feed.lastSynced
                  ? new Date(feed.lastSynced).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : t('prefs.feedNeverSynced', 'Never synced');
                const lastSyncLabel = t('prefs.feedLastSynced', `Last synced: ${syncTimeStr}`, {
                  time: syncTimeStr,
                });
                const toggleTooltip = t('prefs.toggleFeedTooltip', 'Toggle auto-sync for this feed');
                const syncTooltip = t('prefs.syncNowTooltip', 'Sync this calendar feed now');
                const removeTooltip = t('prefs.removeFeedTooltip', 'Remove this calendar feed');

                return (
                  <div
                    key={feed.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: 'var(--card-bg-alt)',
                      border: '1px solid var(--card-border)',
                      borderRadius: '6px',
                      padding: '8px 12px',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                      <input
                        type="checkbox"
                        id={`cal-feed-toggle-${feed.id}`}
                        name={`cal-feed-toggle-${feed.id}`}
                        checked={Boolean(feed.enabled)}
                        onChange={(e) => window.toggleCalendarFeedFromPrefs?.(feed.id, e.target.checked)}
                        title={toggleTooltip}
                        style={{ cursor: 'pointer' }}
                      />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: '0.83rem',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {feed.name}
                        </div>
                        <div
                          style={{
                            fontSize: '0.73rem',
                            color: 'var(--text-muted)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          <span>{lastSyncLabel}</span> · <span>{feed.eventCount || 0} events</span>
                          {feed.lastError ? (
                            <span
                              style={{
                                color: 'var(--danger)',
                                marginLeft: '6px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                              }}
                            >
                              <AlertTriangleIcon size={11} />
                              <span>{feed.lastError}</span>
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => window.syncCalendarFeedFromPrefs?.(feed.id)}
                        title={syncTooltip}
                        aria-label={syncTooltip}
                        style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                      >
                        <RefreshIcon size={12} style={{ verticalAlign: 'middle' }} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => window.removeCalendarFeedFromPrefs?.(feed.id)}
                        title={removeTooltip}
                        aria-label={removeTooltip}
                        style={{ padding: '3px 8px', fontSize: '0.75rem', color: 'var(--danger)' }}
                      >
                        <CloseIcon size={12} style={{ verticalAlign: 'middle' }} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <div
            style={{
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '6px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '0.82rem' }} data-i18n="prefs.addCalendarFeedTitle">
              {t('prefs.addCalendarFeedTitle', 'Add Subscribed Calendar Feed')}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                id="prefs-feed-name-input"
                name="prefs-feed-name-input"
                type="text"
                className="prefs-input"
                placeholder={t('prefs.feedNamePlaceholder', 'e.g. Work Calendar')}
                style={{ flex: 1, minWidth: '140px' }}
                title={t('prefs.feedNameTooltip', 'Display name for this calendar feed')}
                data-i18n-placeholder="prefs.feedNamePlaceholder"
                data-i18n-title="prefs.feedNameTooltip"
              />
              <input
                id="prefs-feed-url-input"
                name="prefs-feed-url-input"
                type="url"
                className="prefs-input"
                placeholder={t('prefs.feedUrlPlaceholder', 'webcal:// or https://.../basic.ics')}
                style={{ flex: 2, minWidth: '220px' }}
                title={t('prefs.feedUrlTooltip', 'Direct iCal or WebCal subscription URL')}
                data-i18n-placeholder="prefs.feedUrlPlaceholder"
                data-i18n-title="prefs.feedUrlTooltip"
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.addCalendarFeedFromPrefs?.()}
                title={t(
                  'prefs.addFeedTooltip',
                  'Subscribe to feed and fetch initial events into Planner proposals',
                )}
                data-i18n-title="prefs.addFeedTooltip"
              >
                <span data-i18n="prefs.addFeedBtn">{t('prefs.addFeedBtn', 'Add & Sync')}</span>
              </button>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              <small
                style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}
                data-i18n="prefs.feedUrlHint"
              >
                {t(
                  'prefs.feedUrlHint',
                  'Paste the private iCal or WebCal address from Google Calendar, Outlook Web, or iCloud Calendar.',
                )}
              </small>
              <button
                type="button"
                className="btn btn-subtle"
                id="btn-toggle-calendar-guide"
                onClick={() => {
                  const next = !guideOpen;
                  setCalendarGuideOpenStore(next);
                  window.toggleCalendarGuidePrefs?.();
                }}
                style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                title={t(
                  'prefs.howToFindLinkTooltip',
                  'Step-by-step instructions for finding your link',
                )}
                data-i18n-title="prefs.howToFindLinkTooltip"
              >
                {guideOpen ? (
                  <>
                    <CloseIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    <span data-i18n="prefs.closeGuideBtn">{t('prefs.closeGuideBtn', 'Close Guide')}</span>
                  </>
                ) : (
                  <>
                    <InfoCircleIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                    <span data-i18n="prefs.howToFindLinkBtn">
                      {t('prefs.howToFindLinkBtn', 'How to find your calendar link?')}
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Collapsible Calendar Link Guide */}
            <div
              id="prefs-calendar-guide-container"
              style={{
                display: guideOpen ? 'block' : 'none',
                marginTop: '8px',
                borderTop: '1px solid var(--card-border)',
                paddingTop: '8px',
              }}
            >
              <TabBar
                tabs={guideTabs}
                activeTab={guideTab}
                onSelect={(tabId) => {
                  setCalendarGuideTabStore(tabId);
                  window.switchPrefsCalendarGuide?.(tabId);
                }}
                className="prefs-cal-guide-tabs"
                tabClassName="setup-wizard-tab-btn"
                activeClassName="active"
                ariaLabel={t('prefs.howToFindLinkBtn', 'Calendar link setup guide')}
                style={{ display: 'flex', gap: '6px', marginBottom: '8px', flexWrap: 'wrap' }}
              />
              <div id="prefs-calendar-guide-content" className="setup-wizard-guide-box">
                {guideTab === 'outlook' ? (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '0.75rem',
                        gap: '10px',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--text-normal)' }}>
                        {t(
                          'setupWizard.outlookGuideIntro',
                          'Outlook Web allows publishing an ICS link that Secretary can sync automatically:',
                        )}
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 10px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        onClick={() => openGuidePortal('outlook')}
                        title={t(
                          'setupWizard.openOutlookSettingsTooltip',
                          'Open Microsoft Outlook Calendar Settings in a new tab',
                        )}
                      >
                        <span>{t('setupWizard.openOutlookSettingsBtn', 'Open Outlook Settings')}</span>
                        <ExternalLinkIcon size={11} />
                      </button>
                    </div>
                    <ol className="setup-wizard-guide-steps">
                      <li>
                        {t(
                          'setupWizard.outlookStep1',
                          'Log in to Outlook on the web at outlook.office.com or outlook.live.com.',
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.outlookStep2',
                          'Go to Settings > Calendar > Shared calendars > Publish a calendar.',
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.outlookStep3',
                          "Select your calendar, choose 'Can view all details', and click 'Publish'.",
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.outlookStep4',
                          'Copy the ICS link, paste it in the feed URL field above, and click Add & Sync.',
                        )}
                      </li>
                    </ol>
                    <div
                      style={{
                        marginTop: '0.75rem',
                        padding: '0.5rem 0.75rem',
                        background: 'var(--bg-secondary)',
                        borderRadius: '6px',
                        fontSize: '0.75rem',
                        color: 'var(--text-muted)',
                        borderLeft: '3px solid var(--accent-color)',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '6px',
                      }}
                    >
                      <InfoCircleIcon size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>
                        {t(
                          'setupWizard.outlookCorporateNote',
                          "If your IT organization disabled 'Publish a calendar', use the Local macOS / Corporate Outlook Helper below.",
                        )}
                      </span>
                    </div>
                  </>
                ) : guideTab === 'google' ? (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '0.75rem',
                        gap: '10px',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--text-normal)' }}>
                        {t(
                          'setupWizard.googleGuideIntro',
                          'Connect Google Calendar using your private secret iCal address:',
                        )}
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 10px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        onClick={() => openGuidePortal('google')}
                        title={t(
                          'setupWizard.openGoogleSettingsTooltip',
                          'Open Google Calendar Settings in a new tab',
                        )}
                      >
                        <span>{t('setupWizard.openGoogleSettingsBtn', 'Open Google Calendar Settings')}</span>
                        <ExternalLinkIcon size={11} />
                      </button>
                    </div>
                    <ol className="setup-wizard-guide-steps">
                      <li>{t('setupWizard.googleStep1', 'Open Google Calendar on desktop and click Settings.')}</li>
                      <li>
                        {t(
                          'setupWizard.googleStep2',
                          "In the left sidebar, click on your calendar under 'Settings for my calendars'.",
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.googleStep3',
                          "Scroll down to 'Integrate calendar' and find 'Secret address in iCal format'.",
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.googleStep4',
                          'Copy that secret URL, paste it above, and click Add & Sync.',
                        )}
                      </li>
                    </ol>
                  </>
                ) : (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        marginBottom: '0.75rem',
                        gap: '10px',
                      }}
                    >
                      <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: 1.45, color: 'var(--text-normal)' }}>
                        {t(
                          'setupWizard.appleGuideIntro',
                          'Subscribe to your iCloud Calendar with WebCal:',
                        )}
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{
                          fontSize: '0.75rem',
                          padding: '4px 10px',
                          whiteSpace: 'nowrap',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                        onClick={() => openGuidePortal('apple')}
                        title={t(
                          'setupWizard.openAppleSettingsTooltip',
                          'Open iCloud Calendar in a new tab',
                        )}
                      >
                        <span>{t('setupWizard.openAppleCalendarBtn', 'Open iCloud Calendar')}</span>
                        <ExternalLinkIcon size={11} />
                      </button>
                    </div>
                    <ol className="setup-wizard-guide-steps">
                      <li>
                        {t(
                          'setupWizard.appleStep1',
                          'In Apple Calendar on Mac or iCloud.com, click the share icon next to your calendar.',
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.appleStep2',
                          "Check 'Public Calendar' to generate an iCal subscription URL.",
                        )}
                      </li>
                      <li>
                        {t(
                          'setupWizard.appleStep3',
                          'Copy the webcal:// link, paste it into the field above, and click Add & Sync.',
                        )}
                      </li>
                    </ol>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Pane 2: Watched Folder & Local Sync Script */}
        <div id="prefs-cal-pane-folder" className="prefs-cal-pane" ref={initHiddenDisplay}>
          <WatchedFolderCard
            badgeId="prefs-watched-folder-badge"
            pathContainerId="prefs-watched-folder-path-container"
            pathDisplayId="prefs-watched-folder-path-display"
            copyBtnId="btn-copy-watched-folder-path"
            emptyNoticeId="prefs-watched-folder-empty-notice"
            changeBtnId="btn-change-watched-folder"
            showFolderSummaryAndFileActions
          />

          <div
            style={{
              background: 'var(--card-bg-alt)',
              border: '1px dashed var(--card-border)',
              borderRadius: '6px',
              padding: '12px',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '0.83rem', marginBottom: '4px' }} data-i18n="prefs.localCalendarHelperTitle">
              {t('prefs.localCalendarHelperTitle', 'Local macOS / Corporate Outlook Helper')}
            </div>
            <p
              style={{ margin: '0 0 8px 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}
              data-i18n="prefs.localCalendarHelperDesc"
            >
              {t(
                'prefs.localCalendarHelperDesc',
                'If corporate IT blocks cloud calendar feeds, run the local sync script directly on macOS to extract Outlook Desktop & Apple Calendar meetings into Secretary proposals.',
              )}
            </p>

            <div
              id="prefs-sync-script-empty-notice"
              ref={initHiddenDisplay}
              style={{
                padding: '12px',
                background: 'var(--card-bg)',
                border: '1px dashed var(--card-border)',
                borderRadius: '6px',
                marginTop: '8px',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                textAlign: 'center',
              }}
            >
              <InfoCircleIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.noObservedFolderScriptDesc">
                {t(
                  'prefs.noObservedFolderScriptDesc',
                  'Configure an observed folder above to display the local sync script path and terminal command.',
                )}
              </span>
            </div>

            <div id="prefs-sync-script-content-box">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  id="btn-place-sync-script"
                  onClick={() => window.CalendarSyncService?.placeSyncScriptInWatchedFolder?.()}
                  title={t(
                    'prefs.placeScriptInFolderTooltip',
                    'Save sync_local_calendar.ps1 and sync_local_calendar.sh directly into the watched folder',
                  )}
                  data-i18n-title="prefs.placeScriptInFolderTooltip"
                  style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                >
                  <FolderIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  <span data-i18n="prefs.placeScriptInFolderBtn">
                    {t('prefs.placeScriptInFolderBtn', 'Place Script in Watched Folder')}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  id="btn-download-sync-script"
                  onClick={() => window.CalendarSyncService?.downloadSyncScript?.()}
                  title={t(
                    'prefs.downloadSyncScriptTooltip',
                    'Download the local calendar sync script (.sh / .ps1) to run on your computer',
                  )}
                  data-i18n-title="prefs.downloadSyncScriptTooltip"
                  style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                >
                  <DownloadIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  <span data-i18n="prefs.downloadSyncScriptBtn">
                    {t('prefs.downloadSyncScriptBtn', 'Download Script')}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  id="btn-run-local-sync"
                  ref={initHiddenDisplay}
                  onClick={() => window.CalendarSyncService?.runLocalSyncScript?.()}
                  title={t(
                    'prefs.runLocalSyncTooltip',
                    'Run local calendar sync script in background in a separate thread',
                  )}
                  data-i18n-title="prefs.runLocalSyncTooltip"
                  style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                >
                  <PlayIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  <span data-i18n="prefs.runLocalSyncBtn">
                    {t('prefs.runLocalSyncBtn', 'Run Sync Now')}
                  </span>
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '4px',
                  flexWrap: 'wrap',
                  gap: '4px',
                }}
              >
                <span
                  style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}
                  data-i18n="prefs.localSyncCmdTooltip"
                >
                  {t('prefs.localSyncCmdTooltip', 'Command to run local calendar sync in Terminal')}
                </span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="setup-wizard-tab-btn"
                    id="btn-cmd-platform-win"
                    onClick={() => window.CalendarSyncService?.setPlatformOverride?.('win')}
                    style={{ fontSize: '0.7rem', padding: '2px 6px' }}
                    title={t('prefs.cmdPlatformWinTooltip', 'Display PowerShell command for Windows')}
                    data-i18n-title="prefs.cmdPlatformWinTooltip"
                    data-i18n="prefs.cmdPlatformWindows"
                  >
                    {t('prefs.cmdPlatformWindows', 'Windows PowerShell (.ps1)')}
                  </button>
                  <button
                    type="button"
                    className="setup-wizard-tab-btn"
                    id="btn-cmd-platform-mac"
                    onClick={() => window.CalendarSyncService?.setPlatformOverride?.('mac')}
                    style={{ fontSize: '0.7rem', padding: '2px 6px' }}
                    title={t(
                      'prefs.cmdPlatformMacTooltip',
                      'Display terminal command for macOS and Linux',
                    )}
                    data-i18n-title="prefs.cmdPlatformMacTooltip"
                    data-i18n="prefs.cmdPlatformMac"
                  >
                    {t('prefs.cmdPlatformMac', 'macOS / Linux (.sh)')}
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'stretch',
                  width: '100%',
                  border: '1px solid var(--card-border)',
                  borderRadius: '6px',
                  background: 'var(--card-bg)',
                  overflow: 'hidden',
                }}
              >
                <div
                  id="prefs-local-sync-cmd"
                  style={{
                    flex: 1,
                    fontFamily: "'Fira Code',monospace",
                    fontSize: '0.75rem',
                    padding: '7px 10px',
                    color: 'var(--text)',
                    overflowX: 'auto',
                    whiteSpace: 'nowrap',
                    display: 'flex',
                    alignItems: 'center',
                    userSelect: 'all',
                  }}
                  title={t('prefs.localSyncCmdTooltip', 'Command to run local calendar sync in Terminal')}
                  data-i18n-title="prefs.localSyncCmdTooltip"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  id="btn-copy-local-sync-cmd"
                  onClick={() => window.copyLocalCalendarSyncCmd?.()}
                  style={{
                    border: 'none',
                    borderLeft: '1px solid var(--card-border)',
                    borderRadius: 0,
                    padding: '0 12px',
                    fontSize: '0.74rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    whiteSpace: 'nowrap',
                    background: 'var(--card-bg-alt)',
                    flexShrink: 0,
                    cursor: 'pointer',
                  }}
                  title={t('prefs.localSyncCmdTooltip', 'Copy terminal command to clipboard')}
                  data-i18n-title="prefs.localSyncCmdTooltip"
                >
                  <CopyIcon size={12} style={{ verticalAlign: 'middle', marginRight: '2px' }} />
                  <span data-i18n="common.copy">{t('common.copy', 'Copy')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Pane 3: External AI Agent */}
        <div id="prefs-cal-pane-agent" className="prefs-cal-pane" ref={initHiddenDisplay}>
          <WatchedFolderCard
            badgeId="prefs-agent-watched-folder-badge"
            pathContainerId="prefs-agent-watched-folder-path-container"
            pathDisplayId="prefs-agent-watched-folder-path-display"
            copyBtnId="btn-copy-agent-watched-folder-path"
            emptyNoticeId="prefs-agent-watched-folder-empty-notice"
            changeBtnId="btn-change-agent-watched-folder"
          />

          <div
            style={{
              background: 'var(--card-bg-alt)',
              border: '1px solid var(--card-border)',
              borderRadius: '6px',
              padding: '12px',
            }}
          >
            <div style={{ fontWeight: 600, fontSize: '0.83rem', marginBottom: '4px' }} data-i18n="prefs.externalAgentPromptLabel">
              {t('prefs.externalAgentPromptLabel', 'External Agent Guidelines (Mail & Calendar)')}
            </div>
            <p
              style={{ margin: '0 0 8px 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}
              data-i18n="prefs.externalAgentPromptDesc"
            >
              {t(
                'prefs.externalAgentPromptDesc',
                'Copy and paste these guidelines into an external AI agent or automation script to extract calendar events from your mail program into planner-proposals.json.',
              )}
            </p>
            <div
              id="prefs-agent-instructions-empty-notice"
              ref={initHiddenDisplay}
              style={{
                padding: '12px',
                background: 'var(--card-bg)',
                border: '1px dashed var(--card-border)',
                borderRadius: '6px',
                marginTop: '8px',
                fontSize: '0.78rem',
                color: 'var(--text-muted)',
                textAlign: 'center',
              }}
            >
              <InfoCircleIcon size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
              <span data-i18n="prefs.noObservedFolderAgentDesc">
                {t(
                  'prefs.noObservedFolderAgentDesc',
                  'Configure an observed folder above to generate external agent instructions with your exact disk path.',
                )}
              </span>
            </div>
            <div id="prefs-agent-instructions-content-box">
              <div
                id="prefs-agent-watched-folder-notice"
                ref={initTextOnce(
                  t(
                    'prefs.agentWatchedFolderNotice',
                    'Guidelines configured to write directly into watched folder: Local Notes Folder',
                  ),
                )}
                style={{
                  fontSize: '0.76rem',
                  padding: '6px 10px',
                  background: 'var(--card-bg)',
                  borderLeft: '3px solid var(--accent)',
                  borderRadius: '4px',
                  marginBottom: '8px',
                  fontWeight: 500,
                  color: 'var(--text)',
                }}
              />
              <div style={{ position: 'relative', width: '100%' }}>
                <textarea
                  id="prefs-external-agent-prompt"
                  name="prefs-external-agent-prompt"
                  ref={initReadOnly}
                  aria-label={t(
                    'prefs.externalAgentPromptLabel',
                    'External Agent Guidelines (Mail & Calendar)',
                  )}
                  style={{
                    fontFamily: "'Fira Code',monospace",
                    fontSize: '.72rem',
                    lineHeight: 1.35,
                    height: '140px',
                    width: '100%',
                    background: 'var(--card-bg)',
                    border: '1px solid var(--card-border)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '.5rem',
                    paddingTop: '2.2rem',
                    resize: 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  id="btn-copy-agent-prompt"
                  onClick={() => window.copyExternalAgentPrompt?.()}
                  title={t(
                    'prefs.copyAgentPromptTooltip',
                    'Copy external agent mail-to-planner instructions to clipboard',
                  )}
                  data-i18n-title="prefs.copyAgentPromptTooltip"
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    padding: '.2rem .55rem',
                    fontSize: '.72rem',
                    zIndex: 10,
                    background: 'var(--card-bg-alt)',
                    border: '1px solid var(--card-border)',
                    borderRadius: '4px',
                  }}
                >
                  <CopyIcon size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                  <span data-i18n="prefs.copyAgentPromptBtn">
                    {t('prefs.copyAgentPromptBtn', 'Copy Guidelines')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PrefsSection>
  );
}
