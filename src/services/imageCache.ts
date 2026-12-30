/**
 * Images that were read, as data URLs. The images themselves are stored in the folder or on the device:
 * this only saves reading them again, so beyond the limit the ones not used for longest are dropped.
 */

/** In characters, which is about the memory in bytes. A phone closes a page that takes too much. */
export function imageCacheLimit(): number {
  const isPhone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return (isPhone ? 24 : 96) * 1024 * 1024;
}

const fileNameOf = (path: string): string => path.split('/').pop() || path;

/** An image can be stored under several paths, which all end with its file name. They are dropped together. */
export class ImageCache extends Map<string, string> {
  /** By file name, the ones used last at the end */
  private images = new Map<string, { size: number; paths: Set<string> }>();
  private total = 0;

  constructor(private limit: () => number = imageCacheLimit) {
    super();
  }

  /** The characters of all images */
  get characters(): number {
    return this.total;
  }

  override get(path: string): string | undefined {
    const dataUrl = super.get(path);
    if (dataUrl !== undefined) {
      const name = fileNameOf(path);
      const image = this.images.get(name)!;
      this.images.delete(name);
      this.images.set(name, image);
    }
    return dataUrl;
  }

  override set(path: string, dataUrl: string): this {
    const name = fileNameOf(path);
    const image = this.images.get(name) || { size: 0, paths: new Set<string>() };
    this.total += dataUrl.length - image.size;
    image.size = dataUrl.length;
    image.paths.add(path);
    this.images.delete(name);
    this.images.set(name, image);
    super.set(path, dataUrl);
    const limit = this.limit();
    for (const [oldest, { size, paths }] of this.images) {
      if (this.total <= limit || oldest === name) break;
      for (const each of paths) super.delete(each);
      this.images.delete(oldest);
      this.total -= size;
    }
    return this;
  }

  override delete(path: string): boolean {
    const name = fileNameOf(path);
    const image = this.images.get(name);
    if (image?.paths.delete(path) && !image.paths.size) {
      this.images.delete(name);
      this.total -= image.size;
    }
    return super.delete(path);
  }

  override clear(): void {
    this.images.clear();
    this.total = 0;
    super.clear();
  }
}
