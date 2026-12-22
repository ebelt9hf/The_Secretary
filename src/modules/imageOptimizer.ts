/**
 * Image Compression & Quality Engine.
 * Replaces legacy `js/app-image-optimizer.js`.
 */

export type ImageQualityMode = 'standard' | 'high' | 'original';

export interface ImageQualityPreset {
  maxWidth: number;
  maxHeight: number;
  quality: number;
  mimeType: string;
}

const INLINE_DOC_LIMIT_BYTES = 500 * 1024;

export const ImageOptimizer = {
  QUALITY_PRESETS: {
    standard: {
      maxWidth: 1920,
      maxHeight: 1080,
      quality: 0.85,
      mimeType: 'image/webp',
    },
    high: {
      maxWidth: 3840,
      maxHeight: 2160,
      quality: 0.95,
      mimeType: 'image/webp',
    },
    original: {
      maxWidth: Infinity,
      maxHeight: Infinity,
      quality: 1.0,
      mimeType: 'original',
    },
  } as Record<ImageQualityMode, ImageQualityPreset>,

  INLINE_DOC_LIMIT_BYTES,

  calculateDimensions(
    origWidth: number,
    origHeight: number,
    maxWidth: number,
    maxHeight: number,
  ): { width: number; height: number } {
    const w = Number(origWidth);
    const h = Number(origHeight);
    if (!w || !h || w <= 0 || h <= 0 || Number.isNaN(w) || Number.isNaN(h)) {
      return {
        width: Math.min(Number(maxWidth) || 1920, 1920),
        height: Math.min(Number(maxHeight) || 1080, 1080),
      };
    }
    const maxW = Number(maxWidth);
    const maxH = Number(maxHeight);
    if (!Number.isFinite(maxW) && !Number.isFinite(maxH)) {
      return {
        width: Math.min(Math.round(w), 16384),
        height: Math.min(Math.round(h), 16384),
      };
    }
    const effectiveMaxW = Number.isFinite(maxW) ? maxW : 16384;
    const effectiveMaxH = Number.isFinite(maxH) ? maxH : 16384;

    if (w <= effectiveMaxW && h <= effectiveMaxH) {
      return { width: Math.round(w), height: Math.round(h) };
    }
    const ratio = Math.min(effectiveMaxW / w, effectiveMaxH / h);
    return {
      width: Math.max(1, Math.round(w * ratio)),
      height: Math.max(1, Math.round(h * ratio)),
    };
  },

  shouldRouteToBlobStorage(
    payload: string | Blob | ArrayBufferLike | { size?: number; byteLength?: number } | null | undefined,
    thresholdBytes = INLINE_DOC_LIMIT_BYTES,
  ): boolean {
    if (!payload) return false;
    let sizeInBytes = 0;
    if (typeof payload === 'string') {
      if (payload.startsWith('data:')) {
        const commaIdx = payload.indexOf(',');
        const base64Len = commaIdx >= 0 ? payload.length - commaIdx - 1 : payload.length;
        sizeInBytes = Math.round((base64Len * 3) / 4);
      } else {
        sizeInBytes = payload.length;
      }
    } else if (typeof (payload as Blob).size === 'number') {
      sizeInBytes = (payload as Blob).size;
    } else if ((payload as ArrayBufferView).byteLength) {
      sizeInBytes = (payload as ArrayBufferView).byteLength;
    }
    return sizeInBytes > thresholdBytes;
  },

  async compressImage(
    imageSource: string | Blob | HTMLImageElement | { src?: string; width?: number; height?: number; naturalWidth?: number; naturalHeight?: number },
    qualityMode: ImageQualityMode = 'standard',
  ): Promise<string> {
    const preset = this.QUALITY_PRESETS[qualityMode] || this.QUALITY_PRESETS.standard;
    if (qualityMode === 'original') {
      if (typeof imageSource === 'string') return imageSource;
      if (imageSource instanceof Blob) return await this.blobToDataUrl(imageSource);
      if (typeof HTMLElement !== 'undefined' && imageSource instanceof HTMLElement && imageSource.tagName === 'IMG') {
        return (imageSource as HTMLImageElement).src;
      }
    }

    const img = await this._loadImage(imageSource);
    const { width, height } = this.calculateDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      preset.maxWidth,
      preset.maxHeight,
    );

    let canvas: HTMLCanvasElement | OffscreenCanvas;
    if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
    } else if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height);
    } else {
      return typeof imageSource === 'string' ? imageSource : await this.blobToDataUrl(imageSource as Blob);
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) {
      return typeof imageSource === 'string' ? imageSource : await this.blobToDataUrl(imageSource as Blob);
    }

    ctx.drawImage(img as CanvasImageSource, 0, 0, width, height);

    let result = '';
    if ('toDataURL' in canvas && typeof canvas.toDataURL === 'function') {
      try {
        result = canvas.toDataURL(preset.mimeType, preset.quality);
      } catch {
        result = '';
      }
    } else if ('convertToBlob' in canvas && typeof canvas.convertToBlob === 'function') {
      try {
        const blob = await canvas.convertToBlob({ type: preset.mimeType, quality: preset.quality });
        result = await this.blobToDataUrl(blob);
      } catch {
        result = '';
      }
    }

    if (!result || typeof result !== 'string' || result === 'data:,' || result.length < 50 || !result.startsWith('data:image/')) {
      if ('toDataURL' in canvas && typeof canvas.toDataURL === 'function') {
        try {
          result = canvas.toDataURL('image/png');
        } catch {}
      }
    }

    if (!result || typeof result !== 'string' || result === 'data:,' || result.length < 50 || !result.startsWith('data:image/')) {
      return typeof imageSource === 'string' ? imageSource : await this.blobToDataUrl(imageSource as Blob);
    }

    return result;
  },

  _loadImage(
    source: string | Blob | HTMLImageElement | { src?: string; width?: number; height?: number; naturalWidth?: number; naturalHeight?: number },
  ): Promise<{ width: number; height: number; naturalWidth: number; naturalHeight: number }> {
    return new Promise((resolve, reject) => {
      if (typeof source === 'string' && source.startsWith('data:image/svg+xml')) {
        try {
          const decoded = decodeURIComponent(source).toLowerCase();
          if (decoded.includes('<script') || decoded.includes('javascript:')) {
            return reject(new Error('SVG with active scripts is rejected for security'));
          }
        } catch {}
      }

      if (typeof Image === 'undefined') {
        const obj = source as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | null;
        return resolve({
          width: obj?.width || 1920,
          height: obj?.height || 1080,
          naturalWidth: obj?.naturalWidth || 1920,
          naturalHeight: obj?.naturalHeight || 1080,
        });
      }

      if (
        typeof HTMLElement !== 'undefined' &&
        source instanceof HTMLElement &&
        source.tagName === 'IMG' &&
        (source as HTMLImageElement).complete &&
        (source as HTMLImageElement).naturalWidth
      ) {
        return resolve(source as HTMLImageElement);
      }

      const img = new Image();
      let createdUrl: string | null = null;
      if (typeof source === 'string' && /^https?:\/\//i.test(source)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (createdUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(createdUrl);
        }
        resolve(img);
      };
      img.onerror = (err) => {
        if (createdUrl && typeof URL !== 'undefined' && URL.revokeObjectURL) {
          URL.revokeObjectURL(createdUrl);
        }
        reject(new Error(`Failed to load image for compression: ${String(err)}`));
      };

      if (typeof source === 'string') {
        img.src = source;
      } else if (source instanceof Blob) {
        if (typeof URL !== 'undefined' && URL.createObjectURL) {
          createdUrl = URL.createObjectURL(source);
          img.src = createdUrl;
        } else {
          reject(new Error('URL.createObjectURL not supported'));
        }
      } else if (source && 'src' in source && source.src) {
        img.src = source.src;
      } else {
        reject(new Error('Unsupported image source type'));
      }
    });
  },

  blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        return resolve('data:image/webp;base64,mock');
      }
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  },
};

export function installImageOptimizer(): void {
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).ImageOptimizer = ImageOptimizer;
  }
}
