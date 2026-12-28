const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 20000;

function startsWith(bytes, signature, offset = 0) {
  return Buffer.from(bytes.subarray(offset, offset + signature.length)).toString('latin1') === signature;
}

/** One step at a time: a single pattern for all of it can take forever on a file that is made for that. */
function isSvg(text) {
  let rest = text.replace(/^\uFEFF/, '').trimStart();
  for (;;) {
    const end = rest.startsWith('<!--') ? '-->' : /^<(?:\?xml|!DOCTYPE)/i.test(rest) && '>';
    if (!end) return /^<svg[\s>]/i.test(rest);
    const at = rest.indexOf(end);
    if (at < 0) return false;
    rest = rest.slice(at + end.length).trimStart();
  }
}

/** The real type, from the content itself. A login page that answers instead of the picture has none. */
function imageType(bytes) {
  if (startsWith(bytes, '\x89PNG')) return 'image/png';
  if (startsWith(bytes, '\xff\xd8\xff')) return 'image/jpeg';
  if (startsWith(bytes, 'GIF8')) return 'image/gif';
  if (startsWith(bytes, 'RIFF') && startsWith(bytes, 'WEBP', 8)) return 'image/webp';
  if (startsWith(bytes, 'BM')) return 'image/bmp';
  if (startsWith(bytes, 'ftypavif', 4)) return 'image/avif';
  return isSvg(Buffer.from(bytes.subarray(0, 4096)).toString('utf8')) ? 'image/svg+xml' : null;
}

/** The content of an address, or null if it cannot be read or is too large. */
export async function download(url, fetchFn) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  try {
    const response = await fetchFn(parsed.href, { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok || !response.body) return null;
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.byteLength;
      if (size > MAX_BYTES) return null;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch {
    return null; // offline, unknown address, too slow
  }
}

/**
 * Downloads a picture as a data URL, or returns null. The window gets nothing but pictures, so a note
 * cannot use this to read other pages of the user's network. No sign-in data is sent along.
 */
export async function downloadImage(url, fetchFn) {
  const bytes = await download(url, fetchFn);
  const type = bytes && imageType(bytes);
  return type ? `data:${type};base64,${bytes.toString('base64')}` : null;
}
