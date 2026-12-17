import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { KnowledgeGraphModal } from '../../src/components/KnowledgeGraphModal';
import { resetKnowledgeGraphStore } from '../../src/store/knowledgeGraphStore';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export function mountKnowledgeGraphModalForTest(): { act: typeof act; unmount: () => void } {
  resetKnowledgeGraphStore();

  const host = document.createElement('div');
  host.setAttribute('data-test-knowledge-graph-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(React.createElement(KnowledgeGraphModal));
  });

  return {
    act,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host.remove();
      resetKnowledgeGraphStore();
      delete window.__secretaryKnowledgeGraphBridge;
    },
  };
}
