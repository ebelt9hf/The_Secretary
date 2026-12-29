/**
 * Keeps pictures from the internet or a company network with the note. A linked picture is gone as soon as its
 * address cannot be reached (without VPN, for example), and shows its server each time that the note is opened.
 */
interface ImageHost {
  electronAPI?: { downloadImage?: (url: string) => Promise<string | null> };
  ImageOptimizer?: { compressImage?: (input: string, quality: string) => Promise<string> };
}

const TIMEOUT_MS = 20000;
const host = (): ImageHost => window as unknown as ImageHost;
const downloads = new Map<string, Promise<string | null>>(); // two editors can show the same picture

/** In a browser, only servers that allow it let other sites read their pictures. */
function readInBrowser(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(null), TIMEOUT_MS);
    const finish = (dataUrl: string | null) => {
      clearTimeout(timer);
      resolve(dataUrl);
    };
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => finish(null);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext('2d')!.drawImage(img, 0, 0);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(null);
      }
    };
    img.src = url;
  });
}

async function download(url: string): Promise<string | null> {
  const { electronAPI, ImageOptimizer } = host();
  const dataUrl = await (electronAPI?.downloadImage ? electronAPI.downloadImage(url) : readInBrowser(url)).catch(() => null);
  if (!dataUrl?.startsWith('data:image/')) return null;
  // Smaller, like pasted pictures; an animation or drawing would lose its movement or sharpness
  if (/^data:image\/(?:gif|svg)/.test(dataUrl) || !ImageOptimizer?.compressImage) return dataUrl;
  const compressed = await ImageOptimizer.compressImage(dataUrl, 'standard').catch(() => '');
  return compressed.startsWith('data:image/') && compressed.length < dataUrl.length ? compressed : dataUrl;
}

const isRemote = (img: HTMLImageElement): boolean => /^(?:https?:)?\/\//i.test((img.getAttribute('src') || '').trim());

export function countRemoteImages(editor: HTMLElement | null | undefined): number {
  return Array.from(editor?.querySelectorAll('img') || []).filter(isRemote).length;
}

/**
 * Replaces linked pictures in an editor with copies; the next save stores these as files of the note.
 * Resolves to the number of pictures that could not be downloaded. They stay linked.
 */
export async function keepRemoteImages(editor: HTMLElement | null | undefined): Promise<number> {
  const images = Array.from(editor?.querySelectorAll('img') || []).filter(isRemote);
  let missing = 0;
  let isChanged = false;
  await Promise.all(
    images.map(async (img) => {
      const { src } = img;
      if (!downloads.has(src)) downloads.set(src, download(src).finally(() => downloads.delete(src)));
      const dataUrl = await downloads.get(src)!;
      if (!editor!.contains(img) || img.src !== src) return; // another note is open by now, or it was deleted
      if (!dataUrl) {
        missing += 1;
        return;
      }
      img.src = dataUrl;
      img.removeAttribute('srcset');
      img.removeAttribute('data-asset-path');
      isChanged = true;
    }),
  );
  if (isChanged) editor!.dispatchEvent(new Event('input', { bubbles: true }));
  return missing;
}
