import React from 'react';
import { PortalSlot } from './PortalSlot';
import { useI18n } from '../bridge/useI18n';

/**
 * React Floating AI Chat header bar portaling into #floating-chat-header
 * while preserving the direct two-child flex layout expected by draggable CSS.
 */
export function FloatingChatHeader(): React.ReactElement {
  const { t } = useI18n();

  return (
    <PortalSlot targetId="floating-chat-header" clearOnMount>
      <>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          data-react-floating-chat-header="true"
        >
          <span
            className="floating-chat-logo"
            style={{ display: 'inline-flex', alignItems: 'center' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
            </svg>
          </span>
          <span className="floating-chat-title">Secretary</span>
        </div>
        <div
          className="floating-chat-actions"
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <button
            type="button"
            className="floating-chat-btn help-btn"
            id="btn-agent-guide"
            onClick={() => window.AIChatController?.showAgentGuide?.()}
            title={t('chat.guideTooltip', 'AI Assistant Guide')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </button>
          <button
            type="button"
            className="floating-chat-btn popout-btn"
            id="btn-floating-chat-popout"
            onClick={() => window.AIChatController?.popoutToWindow?.()}
            title={t('chat.popoutTooltip', 'Open AI assistant in separate window')}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </button>
          <button
            type="button"
            className="floating-chat-btn min-btn"
            onClick={() => window.minimizeFloatingChat?.()}
            title={t('window.minimize', 'Minimize window')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
          <button
            type="button"
            className="floating-chat-btn close-btn"
            onClick={() => window.toggleFloatingChat?.()}
            title={t('window.close', 'Close window')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
      </>
    </PortalSlot>
  );
}
