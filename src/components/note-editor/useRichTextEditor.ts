import { useCallback, useRef } from 'react';

export interface RichTextEditorAdapter {
  ref: (el: HTMLDivElement | null) => void;
  getElement: () => HTMLDivElement | null;
  getHtml: () => string;
  setHtml: (html: string) => void;
  focus: () => void;
  execCommand: (command: string, value?: string) => boolean;
}

/**
 * Isolated `contenteditable` DOM boundary for the Note Editor (Step 3.6f).
 * Keeps React reconciliation out of rich-text innerHTML/selection mutations.
 */
export function useRichTextEditor(): RichTextEditorAdapter {
  const elementRef = useRef<HTMLDivElement | null>(null);

  const ref = useCallback((el: HTMLDivElement | null) => {
    elementRef.current = el;
    if (el && !el.dataset.reactEditableInit) {
      el.dataset.reactEditableInit = '1';
      el.contentEditable = 'true';
    }
  }, []);

  const getElement = useCallback(() => elementRef.current, []);

  const getHtml = useCallback(() => elementRef.current?.innerHTML || '', []);

  const setHtml = useCallback((html: string) => {
    if (elementRef.current) {
      elementRef.current.innerHTML = html;
    }
  }, []);

  const focus = useCallback(() => {
    elementRef.current?.focus();
  }, []);

  const execCommand = useCallback((command: string, value?: string) => {
    if (typeof document === 'undefined' || !elementRef.current) return false;
    elementRef.current.focus();
    return elementRef.current.ownerDocument.execCommand(command, false, value);
  }, []);

  return { ref, getElement, getHtml, setHtml, focus, execCommand };
}
