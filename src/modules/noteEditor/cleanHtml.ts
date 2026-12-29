// Cleans the text of a note before it is saved.

declare function sanitizeHtmlContent(html: string): string;

export function cleanHtmlBeforeSave(html: string): string {
  if (!html) return html;
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
    const container = doc.body.firstElementChild;
    if (!container) return html;

    // Ensure interactive checkboxes sync checked state to HTML attributes
    container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(chk => {
      chk.toggleAttribute('checked', chk.checked);
    });

    // Which picture is selected belongs to the screen, not to the note
    container.querySelectorAll('.editor-img-selected').forEach(img => {
      img.classList.remove('editor-img-selected');
      if (!img.className) img.removeAttribute('class');
    });

    // Clean corrections
    const corrections = container.querySelectorAll('.inline-correction-wrapper');
    corrections.forEach(wrapper => {
      const delSpan = wrapper.querySelector('.inline-correction-del-line');
      if (delSpan) {
        // Remove diff change tags inside delSpan before unwrapping
        delSpan.querySelectorAll('.diff-change-del').forEach(d => {
          const parentNode = d.parentNode;
          while (d.firstChild && parentNode) parentNode.insertBefore(d.firstChild, d);
          d.remove();
        });
        delSpan.querySelectorAll('.inline-correction-hover-actions, .diff-change-ins').forEach(el => el.remove());
        const parent = wrapper.parentNode;
        while (delSpan.firstChild && parent) {
          parent.insertBefore(delSpan.firstChild, wrapper);
        }
      }
      wrapper.remove();
    });

    // Clean proposals
    const proposals = container.querySelectorAll('.inline-proposal-wrapper');
    proposals.forEach(wrapper => {
      wrapper.remove();
    });

    // Clean KaTeX rendered elements so math stays clean
    container.querySelectorAll('.katex-rendered, [data-latex]').forEach(mathEl => {
      const rawFormula = mathEl.getAttribute('data-latex') || mathEl.getAttribute('data-formula') || '';
      if (rawFormula) {
        mathEl.innerHTML = '';
        mathEl.removeAttribute('data-katex-rendered');
      }
    });
    container.querySelectorAll('.katex, .katex-html').forEach(k => {
      const parentMath = k.closest('[data-latex], .katex-math-span');
      if (!parentMath) k.remove();
    });

    const cleanedHtml = container.innerHTML;
    if (typeof sanitizeHtmlContent === 'function') {
      return sanitizeHtmlContent(cleanedHtml);
    }
    return cleanedHtml;
  } catch(e) {
    console.error('cleanHtmlBeforeSave failed', e);
    return typeof sanitizeHtmlContent === 'function' ? sanitizeHtmlContent(html) : html;
  }
}
window.cleanHtmlBeforeSave = cleanHtmlBeforeSave;

export function convertMentionsToPills(html: string): string {
  return html || '';
}
window.convertMentionsToPills = convertMentionsToPills;
