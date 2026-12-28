import fs from 'node:fs';
import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadImage } from '../../electron/remote-image.js';
import { keepRemoteImages } from '../../src/services/remoteImages.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const pngBytes = Buffer.from(PNG.split(',')[1], 'base64');

describe('The desktop app downloads pictures', () => {
  const answer = (body, status = 200) => vi.fn(async () => new Response(body, { status }));

  it('as a data URL, with the type of the content, without sign-in data', async () => {
    const fetchFn = answer(pngBytes);
    expect(await downloadImage('http://intranet.example/picture?id=1', fetchFn)).toBe(PNG);
    expect(fetchFn.mock.calls[0][1].credentials).toBe('omit');
    expect(await downloadImage('https://a.example/x', answer('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toMatch(/^data:image\/svg\+xml;base64,/);
  });

  it('but gives the window nothing else from the network', async () => {
    expect(await downloadImage('https://a.example/x.png', answer('<html>Sign in <svg></svg></html>'))).toBeNull();
    expect(await downloadImage('https://a.example/x.png', answer('{"secret":1}'))).toBeNull();
    expect(await downloadImage('https://a.example/x.png', answer(pngBytes, 404))).toBeNull();
    expect(await downloadImage('https://a.example/x.png', vi.fn().mockRejectedValue(new Error('offline')))).toBeNull();
    const fetchFn = answer(pngBytes);
    for (const url of ['file:///etc/passwd', 'app://secretary/x.png', 'nonsense']) expect(await downloadImage(url, fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('and recognizes a drawing after comments, also in a file made to keep the app busy', async () => {
    const type = async (body) => (await downloadImage('https://a.example/x', answer(body)))?.slice(0, 18) ?? null;
    expect(await type('\uFEFF<?xml version="1.0"?>\n<!-- a > b -->\n<!DOCTYPE svg>\n<!-- c --> <svg width="1"/>')).toBe('data:image/svg+xml');
    const start = performance.now();
    expect(await type(`<!--${'--><!--'.repeat(500)}`)).toBeNull();
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('and stops at a size limit', async () => {
    let sent = 0;
    const endless = new ReadableStream({
      pull(controller) {
        sent += 1;
        controller.enqueue(sent === 1 ? new Uint8Array(pngBytes) : new Uint8Array(1024 * 1024));
      },
    });
    expect(await downloadImage('https://a.example/x.png', answer(endless))).toBeNull();
    expect(sent).toBeLessThan(40);
  });

  it('only for the app’s own pages', () => {
    const main = fs.readFileSync('electron/main.js', 'utf8');
    expect(main).toMatch(/handle\('download-image', async \(event, url\) => \{\s+if \(!isAuthorizedSender\(event\.sender\)\) throw/);
    expect(fs.readFileSync('electron/preload.cjs', 'utf8')).toContain("invoke('download-image', url)");
  });
});

describe('Linked pictures in an editor', () => {
  let editor, onInput;
  beforeEach(() => {
    editor = document.createElement('div');
    onInput = vi.fn();
    editor.addEventListener('input', onInput);
    window.electronAPI = { downloadImage: vi.fn(async (url) => (url.includes('gone') ? null : PNG)) };
  });
  afterEach(() => { delete window.electronAPI; });

  it('become copies that get saved', async () => {
    editor.innerHTML = '<p>Plan</p><img src="https://wiki.example/a.png" alt="Plan" width="300" srcset="https://wiki.example/b.png 2x">';
    expect(await keepRemoteImages(editor)).toBe(0);
    const img = editor.querySelector('img');
    expect(img.getAttribute('src')).toBe(PNG);
    expect([img.alt, img.getAttribute('width'), img.hasAttribute('srcset')]).toEqual(['Plan', '300', false]);
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('stay linked and are reported if they cannot be downloaded', async () => {
    editor.innerHTML = '<img src="https://wiki.example/gone.png">';
    expect(await keepRemoteImages(editor)).toBe(1);
    expect(editor.querySelector('img').getAttribute('src')).toBe('https://wiki.example/gone.png');
    expect(onInput).not.toHaveBeenCalled();
  });

  it('are left alone if they are already files of the note', async () => {
    editor.innerHTML = `<img src="${PNG}"><img src="notes/_assets/a.png">`;
    await keepRemoteImages(editor);
    expect(window.electronAPI.downloadImage).not.toHaveBeenCalled();
    expect(onInput).not.toHaveBeenCalled();
  });

  it('do not end up in another note that was opened in the meantime', async () => {
    editor.innerHTML = '<img src="https://wiki.example/a.png">';
    const keeping = keepRemoteImages(editor);
    editor.innerHTML = '<p>Another note</p>';
    await keeping;
    expect(editor.innerHTML).toBe('<p>Another note</p>');
    expect(onInput).not.toHaveBeenCalled();
  });
});

it('downloads from a real server', async () => {
  const server = http.createServer((_req, res) => res.end(pngBytes)).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { Readable } = await import('node:stream');
  const viaHttp = (url) => new Promise((resolve, reject) => http.get(url, (res) => resolve({ ok: true, body: Readable.from(res) })).on('error', reject));
  expect(await downloadImage(`http://127.0.0.1:${server.address().port}/a`, viaHttp)).toBe(PNG);
  server.close();
});
