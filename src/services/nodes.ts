/**
 * Kinds of nodes. `instanceof` is wrong for the content of a note window: each window has its own classes,
 * and a node keeps those of the window in which it was made.
 */
export const isElement = (node: unknown): node is HTMLElement => (node as Node | null)?.nodeType === 1;
export const isTextNode = (node: unknown): node is Text => (node as Node | null)?.nodeType === 3;
export const isImage = (node: unknown): node is HTMLImageElement => isElement(node) && node.tagName === 'IMG';
