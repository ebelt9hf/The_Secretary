import React, { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { AIChatPanel } from '../../src/components/AIChatPanel';
import { FloatingChatWindow } from '../../src/components/FloatingChatWindow';
import { AttachContextModal } from '../../src/components/modals/AttachContextModal';
import { resetChatPanelStore } from '../../src/store/chatPanelStore';
import { resetAttachContextStore } from '../../src/store/attachContextStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountChatPanelForTest(): () => void {
  resetChatPanelStore();
  resetAttachContextStore();

  const existingChatBody = document.getElementById('floating-chat-body');
  if (existingChatBody) {
    existingChatBody.innerHTML = '';
  }

  const host = document.createElement('div');
  host.setAttribute('data-test-chat-panel-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        existingChatBody
          ? createPortal(React.createElement(AIChatPanel), existingChatBody)
          : React.createElement(FloatingChatWindow),
        React.createElement(AttachContextModal),
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetChatPanelStore();
    resetAttachContextStore();
    delete window.__secretaryChatPanelBridge;
    delete window.__secretaryAttachContextBridge;
  };
}
