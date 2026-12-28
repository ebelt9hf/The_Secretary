import React, { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FloatingChatHeader } from './FloatingChatHeader';
import { AIChatPanel } from './AIChatPanel';
import { registerFloatingChatRefs } from '../store/chatPanelStore';

const FLOATING_CHAT_BODY_STYLE: React.CSSProperties = {
  height: 'calc(100% - 40px)',
  overflow: 'hidden',
  padding: '0.5rem',
  background: 'transparent',
};

const RESIZE_HANDLE_DIRECTIONS = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'] as const;

function isStandaloneChatBody(standalone?: boolean): boolean {
  if (standalone) return true;
  if (typeof document === 'undefined' || !document.body) return false;
  return (
    document.body.classList.contains('secretary-window-standalone') ||
    document.body.classList.contains('chat-window-mode')
  );
}

export interface FloatingChatWindowProps {
  standalone?: boolean;
}

/**
 * Floating Secretary AI Chat shell owning #floating-secretary-chat, its header/body
 * slots, header double-click maximize behavior, and 8-way resize handles.
 */
export function FloatingChatWindow({ standalone }: FloatingChatWindowProps = {}): React.ReactPortal | null {
  const windowRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const initialClassNameRef = useRef<string | null>(null);
  if (initialClassNameRef.current === null) {
    initialClassNameRef.current = isStandaloneChatBody(standalone)
      ? 'floating-chat-window is-open'
      : 'floating-chat-window';
  }

  useLayoutEffect(() => {
    const el = windowRef.current;
    if (el && isStandaloneChatBody(standalone)) {
      el.classList.add('is-open');
    }
    registerFloatingChatRefs({
      windowEl: windowRef.current,
      headerEl: headerRef.current,
      bodyEl: bodyRef.current,
    });
    return () => {
      registerFloatingChatRefs({
        windowEl: null,
        headerEl: null,
        bodyEl: null,
      });
    };
  }, [standalone]);

  if (typeof document === 'undefined' || !document.body) {
    return null;
  }

  const handleHeaderDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || target.closest('button, input, select')) return;
    if (isStandaloneChatBody(standalone)) {
      return;
    }
    window.toggleMaximizeFloatingChat?.();
  };

  return createPortal(
    <div
      ref={windowRef}
      id="floating-secretary-chat"
      className={initialClassNameRef.current}
    >
      <div
        ref={headerRef}
        className="floating-chat-header"
        id="floating-chat-header"
        onDoubleClick={handleHeaderDoubleClick}
      >
        <FloatingChatHeader inline />
      </div>
      <div
        ref={bodyRef}
        id="floating-chat-body"
        className="floating-chat-body chat-panel"
        style={FLOATING_CHAT_BODY_STYLE}
      >
        <AIChatPanel inline />
      </div>
      {RESIZE_HANDLE_DIRECTIONS.map((dir) => (
        <div key={dir} className={`chat-resize-handle resize-${dir}`} />
      ))}
    </div>,
    document.body,
  );
}
