import React, { useEffect, useRef } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { useEscapeToClose } from '../../hooks/useEscapeToClose';
import type { PlannerMoreDropdownPayload } from '../../types/secretary';
import { openPlannerShortcutsModalStore } from '../../store/plannerDialogsStore';
import { CalendarIcon, DownloadIcon, UploadIcon } from '../ui/Icons';

interface PlannerMoreDropdownProps {
  dropdown: PlannerMoreDropdownPayload & { requestId: number };
  onClose: () => void;
}

function KeyboardShortcutsIcon(): React.ReactElement {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="4" width="20" height="16" rx="2" ry="2" />
      <line x1="6" y1="8" x2="6.01" y2="8" />
      <line x1="10" y1="8" x2="10.01" y2="8" />
      <line x1="14" y1="8" x2="14.01" y2="8" />
      <line x1="18" y1="8" x2="18.01" y2="8" />
      <line x1="6" y1="12" x2="6.01" y2="12" />
      <line x1="18" y1="12" x2="18.01" y2="12" />
      <line x1="7" y1="16" x2="17" y2="16" />
    </svg>
  );
}

/**
 * Portal dropdown menu triggered from Planner's More (`...`) button.
 */
export function PlannerMoreDropdown({
  dropdown,
  onClose,
}: PlannerMoreDropdownProps): React.ReactElement {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent): void => {
      const target = event.target as Node | null;
      if (menuRef.current && target && menuRef.current.contains(target)) return;
      if (dropdown.anchorId && target instanceof Element && target.closest(`#${CSS.escape(dropdown.anchorId)}`)) return;
      onClose();
    };

    const timer = window.setTimeout(() => {
      document.addEventListener('click', handleOutsideClick, true);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', handleOutsideClick, true);
    };
  }, [dropdown.anchorId, dropdown.requestId, onClose]);
  useEscapeToClose(onClose);

  return (
    <div
      ref={menuRef}
      id="planner-more-dropdown-menu"
      className="planner-more-dropdown-menu"
      role="menu"
      data-react-planner-more-dropdown="true"
      style={{
        position: 'fixed',
        top: `${Math.round(dropdown.top)}px`,
        left: `${Math.round(dropdown.left)}px`,
        zIndex: 10000,
      }}
    >
      <button
        type="button"
        role="menuitem"
        id="planner-more-connect-calendar"
        className="planner-more-menu-item"
        title={t('planner.connectCalendarTooltip')}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
          window.openCalendarSettings?.();
        }}
      >
        <span className="planner-more-menu-icon">
          <CalendarIcon size={15} />
        </span>
        <span>{t('planner.connectCalendar')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        className="planner-more-menu-item"
        title={t('planner.importIcsTooltip', 'Import events from an .ics calendar file')}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
          window.importPlannerICS?.();
        }}
      >
        <span className="planner-more-menu-icon">
          <UploadIcon size={15} />
        </span>
        <span>{t('planner.importIcs', 'Import ICS...')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        className="planner-more-menu-item"
        title={t('planner.exportIcsTooltip', 'Export visible calendar schedule as an .ics file')}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
          window.exportPlannerWeekToICS?.();
        }}
      >
        <span className="planner-more-menu-icon">
          <DownloadIcon size={15} />
        </span>
        <span>{t('planner.exportIcs', 'Export Week to ICS')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        className="planner-more-menu-item"
        title={t('planner.shortcutsMenuTooltip', 'View planner keyboard shortcuts')}
        onClick={(event) => {
          event.stopPropagation();
          onClose();
          openPlannerShortcutsModalStore();
        }}
      >
        <span className="planner-more-menu-icon">
          <KeyboardShortcutsIcon />
        </span>
        <span>{t('shortcuts.title', 'Shortcuts')}</span>
      </button>
    </div>
  );
}
