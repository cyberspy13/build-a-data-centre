// Headless Google Chrome over the DevTools protocol: open pages, run code in them, click, take pictures.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PLACES = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function openChrome() {
  const exe = PLACES.find(f => existsSync(f)); if (!exe) throw new Error('Google Chrome was not found. Set CHROME to the path of chrome.exe.');
  const port = 9300 + Math.floor(Math.random() * 500), profile = mkdtempSync(path.join(os.tmpdir(), 'dc-chrome-'));
  const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  let url; for (let i = 0; i < 100 && !url; i++) { await wait(120); try { url = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page').webSocketDebuggerUrl; } catch { /* not ready yet */ } }
  if (!url) { chrome.kill(); throw new Error('Chrome did not start.'); }
  const ws = new WebSocket(url); await new Promise(r => { ws.onopen = r; });
  let id = 0; const open = new Map(), errors = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id) { const p = open.get(d.id); open.delete(d.id); if (d.error) p[1](new Error(d.error.message)); else p[0](d.result); }
    else if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; errors.push((e.exception && e.exception.description) || e.text); }
  };
  const cmd = (method, params = {}) => new Promise((a, b) => { open.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
  await cmd('Page.enable'); await cmd('Runtime.enable');
  const t = {
    wait, cmd, errors,
    size: (width, height, scale = 1, mobile = false) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile }),
    go: async u => { await cmd('Page.navigate', { url: u }); await wait(700); },
    run: async code => {
      const r = await cmd('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('page: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
      return r.result.value;
    },
    shot: async file => { const r = await cmd('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    // click on the first visible button or link with this text
    click: async text => {
      const p = await t.run(`(() => { const e = [...(document.querySelector('dialog[open]') || document).querySelectorAll('button,[role=button],a')].filter(e => e.textContent.includes(${JSON.stringify(text)}) && e.getClientRects().length)[0];
        if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (!p) throw new Error('not found on the page: ' + text);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: p[0], y: p[1], button: 'left', clickCount: 1 });
      await wait(60);
    },
    close: async () => { try { await cmd('Browser.close'); } catch { /* already closed */ } await wait(300); chrome.kill(); await wait(300); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* Windows still holds a file */ } },
  };
  return t;
}
