import React, { useCallback, useState } from 'react';
import { useI18n } from '../../bridge/useI18n';
import { ContextMenu, type ContextMenuItem } from './ContextMenu';

/** Three dots with the actions that have no room on a phone. Only shown there (css/app-phone.css). */
export function MoreMenu({ id, items }: { id: string; items: ContextMenuItem[] }): React.ReactElement {
  const { t } = useI18n();
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const label = t('planner.moreOptions', 'More options');
  return (
    <>
      <button
        type="button"
        id={id}
        className="topbar-icon-btn phone-more-btn"
        title={label}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(e) => {
          const { right, bottom } = e.currentTarget.getBoundingClientRect();
          setAnchor(anchor ? null : { x: right, y: bottom + 4 });
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      <ContextMenu
        isOpen={anchor !== null}
        onClose={close}
        anchorX={anchor?.x ?? 0}
        anchorY={anchor?.y ?? 0}
        zIndex={100000}
        className="note-card-context-menu phone-more-menu"
        items={items}
      />
    </>
  );
}
