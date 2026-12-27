#!/usr/bin/env node
/**
 * Sand Swarm QA Playtest & Media Capture Harness
 *
 * Uses local Chromium via CDP (Node built-in WebSocket) + ffmpeg.
 * Zero external npm dependencies required.
 *
 * Usage:
 *   node rounds/tools/capture_harness.mjs --smoke
 *   node rounds/tools/capture_harness.mjs --inspect --url /v1/index.html
 *   node rounds/tools/capture_harness.mjs --entry v1 --round 01 [--plan rounds/tools/plan-v1.json]
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
  '.wgsl': 'text/plain; charset=utf-8',
};

export function findBrowserBinary(preferred) {
  if (preferred && fs.existsSync(preferred)) return preferred;
  const home = os.homedir();
  const candidates = [
    '/usr/bin/chromium',
    path.join(home, '.cache/ms-playwright/chromium-1259/chrome-linux64/chrome'),
    path.join(home, '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome'),
    path.join(home, '.cache/ms-playwright/chromium-1234/chrome-linux64/chrome'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium binary found.');
}

export function startStaticServer(rootDir, extraRoutes = {}) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);

      if (extraRoutes[pathname]) {
        const route = extraRoutes[pathname];
        res.writeHead(200, { 'Content-Type': route.contentType || 'text/html; charset=utf-8' });
        res.end(route.body);
        return;
      }

      let relPath = pathname.replace(/^\/+/, '');
      if (!relPath || relPath.endsWith('/')) relPath += 'index.html';
      const filePath = path.resolve(rootDir, relPath);

      if (!filePath.startsWith(path.resolve(rootDir))) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
          if (pathname === '/favicon.ico') {
            res.writeHead(204);
            res.end();
            return;
          }
          res.writeHead(404);
          res.end(`Not found: ${pathname}`);
          return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(filePath).pipe(res);
      });
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

export class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
        if (msg.id) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            clearTimeout(entry.timer);
            if (msg.error) {
              entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
            } else {
              entry.resolve(msg.result);
            }
          }
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method);
          if (handlers) {
            for (const fn of handlers) fn(msg.params || {});
          }
        }
      });
      ws.addEventListener('close', () => {
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(new Error('CDP WebSocket closed'));
        }
        this.pending.clear();
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  send(method, params = {}, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout (${timeoutMs}ms): ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws && this.ws.readyState <= 1) {
      this.ws.close();
    }
  }
}

export async function launchChromium({ browserPath, width = 1280, height = 720 } = {}) {
  const bin = findBrowserBinary(browserPath);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-qa-chrome-'));

  const args = [
    '--headless=new',
    `--window-size=${width},${height}`,
    `--user-data-dir=${userDataDir}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-popup-blocking',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--mute-audio',
    'about:blank',
  ];

  const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrBuf = '';

  const wsBrowserUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for DevTools WebSocket. stderr:\n${stderrBuf}`));
    }, 15000);

    const onData = (chunk) => {
      const text = chunk.toString();
      stderrBuf += text;
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    proc.stderr.on('data', onData);
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium exited early (${code}). stderr:\n${stderrBuf}`));
    });
  });

  const debugOrigin = wsBrowserUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');

  // Wait for at least one page target
  let target = null;
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${debugOrigin}/json/list`);
    const list = await res.json();
    target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (target) break;
    await sleep(100);
  }
  if (!target) {
    proc.kill('SIGKILL');
    throw new Error('Could not find Chromium page target.');
  }

  const cdp = new CDPClient(target.webSocketDebuggerUrl);
  await cdp.connect();

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // Auto-dismiss JS dialogs
  cdp.on('Page.javascriptDialogOpening', () => {
    cdp.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
  });

  // Inject lightweight telemetry hook (WASM load monitor + rAF FPS counter)
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      (() => {
        window.__QA__ = {
          wasmLoads: [],
          frameTimes: [],
          lastFrameTs: 0,
          fpsSamples: [],
        };
        const origInst = WebAssembly.instantiate;
        WebAssembly.instantiate = function(bufOrMod, imports) {
          try {
            const bytes = bufOrMod && bufOrMod.byteLength ? bufOrMod.byteLength : 0;
            window.__QA__.wasmLoads.push({ method: 'instantiate', bytes, ts: performance.now() });
          } catch {}
          return origInst.apply(this, arguments);
        };
        if (WebAssembly.instantiateStreaming) {
          const origStream = WebAssembly.instantiateStreaming;
          WebAssembly.instantiateStreaming = function(source, imports) {
            Promise.resolve(source).then((resp) => {
              try {
                window.__QA__.wasmLoads.push({
                  method: 'instantiateStreaming',
                  url: resp && resp.url ? resp.url : 'stream',
                  status: resp && resp.status ? resp.status : 0,
                  ts: performance.now(),
                });
              } catch {}
            }).catch(() => {});
            return origStream.apply(this, arguments);
          };
        }
        let rafCount = 0;
        let windowStart = performance.now();
        function tick(ts) {
          if (window.__QA__.lastFrameTs > 0) {
            const dt = ts - window.__QA__.lastFrameTs;
            if (dt > 0 && dt < 2000) {
              window.__QA__.frameTimes.push(dt);
              if (window.__QA__.frameTimes.length > 600) window.__QA__.frameTimes.shift();
            }
          }
          window.__QA__.lastFrameTs = ts;
          rafCount++;
          if (ts - windowStart >= 500) {
            const fps = (rafCount * 1000) / (ts - windowStart);
            window.__QA__.fpsSamples.push(Number(fps.toFixed(1)));
            if (window.__QA__.fpsSamples.length > 120) window.__QA__.fpsSamples.shift();
            rafCount = 0;
            windowStart = ts;
          }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      })();
    `,
  });

  const telemetry = {
    consoleErrors: [],
    consoleWarnings: [],
    pageErrors: [],
    networkErrors: [],
  };

  cdp.on('Runtime.consoleAPICalled', (p) => {
    const text = (p.args || [])
      .map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type))
      .join(' ');
    if (p.type === 'error') telemetry.consoleErrors.push(text);
    else if (p.type === 'warning') telemetry.consoleWarnings.push(text);
  });

  cdp.on('Runtime.exceptionThrown', (p) => {
    const ex = p.exceptionDetails || {};
    const msg = ex.exception?.description || ex.text || 'Unknown exception';
    telemetry.pageErrors.push(msg);
  });

  cdp.on('Log.entryAdded', (p) => {
    const entry = p.entry || {};
    if (entry.level === 'error') {
      telemetry.consoleErrors.push(`[${entry.source}] ${entry.text}${entry.url ? ` (${entry.url})` : ''}`);
    }
  });

  cdp.on('Network.responseReceived', (p) => {
    const resp = p.response || {};
    if (resp.status >= 400 && !String(resp.url || '').endsWith('/favicon.ico')) {
      telemetry.networkErrors.push(`HTTP ${resp.status} ${resp.url}`);
    }
  });

  cdp.on('Network.loadingFailed', (p) => {
    if (!p.canceled) {
      telemetry.networkErrors.push(`${p.errorText || 'failed'} (type=${p.type})`);
    }
  });

  const cleanup = async () => {
    try { cdp.close(); } catch {}
    try { proc.kill('SIGTERM'); } catch {}
    await sleep(150);
    try { proc.kill('SIGKILL'); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  };

  return { cdp, proc, telemetry, cleanup };
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function evalJS(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  }
  return res.result?.value;
}

export async function navigate(cdp, url, waitMs = 1200) {
  const loaded = new Promise((resolve) => {
    const off = cdp.on('Page.loadEventFired', () => {
      off();
      resolve();
    });
    setTimeout(() => { off(); resolve(); }, 10000);
  });
  await cdp.send('Page.navigate', { url });
  await loaded;
  if (waitMs > 0) await sleep(waitMs);
}

export async function captureScreenshot(cdp, outPath) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const res = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(res.data, 'base64');
  fs.writeFileSync(outPath, buf);
  return outPath;
}

export async function inspectPage(cdp) {
  return await evalJS(cdp, `(() => {
    const isVisible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05;
    };
    const clickables = Array.from(document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"], select, label'))
      .filter(isVisible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || '',
          classes: typeof el.className === 'string' ? el.className : '',
          text: (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 80),
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      });
    const canvases = Array.from(document.querySelectorAll('canvas')).map((c) => {
      const r = c.getBoundingClientRect();
      return {
        id: c.id || '',
        width: c.width,
        height: c.height,
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        visible: isVisible(c),
      };
    });
    let webglInfo = null;
    try {
      const tc = document.createElement('canvas');
      const gl = tc.getContext('webgl2') || tc.getContext('webgl');
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        webglInfo = {
          version: gl.getParameter(gl.VERSION),
          renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        };
      }
    } catch {}
    return {
      title: document.title,
      url: location.href,
      clickables,
      canvases,
      webglInfo,
      qa: window.__QA__ ? {
        wasmLoads: window.__QA__.wasmLoads,
        fpsSamples: window.__QA__.fpsSamples.slice(-15),
        frameCount: window.__QA__.frameTimes.length,
      } : null,
      bodyTextSample: (document.body?.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 400),
    };
  })()`);
}

export async function clickAt(cdp, x, y, button = 'left') {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
  await sleep(30);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
}

export async function clickBySelector(cdp, selector) {
  const pt = await evalJS(cdp, `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pt) return false;
  await clickAt(cdp, pt.x, pt.y);
  return true;
}

export async function clickByText(cdp, pattern) {
  const pt = await evalJS(cdp, `(() => {
    const rx = new RegExp(${JSON.stringify(pattern)}, 'i');
    const els = Array.from(document.querySelectorAll('button, [role="button"], a, label, .btn, .tab, .mode-btn'));
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || s.display === 'none' || s.visibility === 'hidden') continue;
      const txt = (el.innerText || el.textContent || '').trim();
      if (rx.test(txt)) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: txt.slice(0, 60) };
      }
    }
    return null;
  })()`);
  if (!pt) return null;
  await clickAt(cdp, pt.x, pt.y);
  return pt;
}

export async function moveMouse(cdp, x, y, buttons = 0) {
  await cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: Math.round(x),
    y: Math.round(y),
    button: buttons ? 'left' : 'none',
    buttons,
  });
}

export async function keyEvent(cdp, type, key, code) {
  await cdp.send('Input.dispatchKeyEvent', {
    type,
    key,
    code: code || key,
    windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0,
  });
}

/**
 * Simulates realistic cursor sweeping, flanking around center obstacles,
 * and spiral encirclement maneuvers inside the main canvas.
 */
export async function runManeuverScript(cdp, { durationMs = 10000, holdLeftButton = false, withKeyboardP2 = false, box = null } = {}) {
  let rect = box;
  if (!rect) {
    rect = await evalJS(cdp, `(() => {
      const canvases = Array.from(document.querySelectorAll('canvas'));
      let best = null;
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        if (r.width > 100 && r.height > 100) {
          if (!best || r.width * r.height > best.w * best.h) {
            best = { x: r.left, y: r.top, w: r.width, h: r.height };
          }
        }
      }
      return best || { x: 0, y: 0, w: 1280, h: 720 };
    })()`);
  }

  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const rx = rect.w * 0.34;
  const ry = rect.h * 0.34;

  const start = Date.now();
  const stepMs = 33;

  if (holdLeftButton) {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: Math.round(cx - rx * 0.6),
      y: Math.round(cy),
      button: 'left',
      buttons: 1,
      clickCount: 1,
    });
  }

  const p2Keys = [
    { key: 'ArrowLeft', code: 'ArrowLeft' },
    { key: 'ArrowUp', code: 'ArrowUp' },
    { key: 'ArrowRight', code: 'ArrowRight' },
    { key: 'ArrowDown', code: 'ArrowDown' },
  ];
  let activeKeyIdx = -1;

  while (Date.now() - start < durationMs) {
    const elapsed = Date.now() - start;
    const t = elapsed / durationMs; // 0..1

    let mx, my;
    if (t < 0.25) {
      // Phase 1: Aggressive sweep from left flank toward center barrier & around top
      const p = t / 0.25;
      mx = cx - rx * 0.8 + rx * 1.15 * p;
      my = cy - Math.sin(p * Math.PI) * ry * 0.72;
    } else if (t < 0.55) {
      // Phase 2: Wide flanking arc sweeping around enemy cluster on right side
      const p = (t - 0.25) / 0.30;
      const angle = -Math.PI * 0.75 + p * Math.PI * 2.1;
      mx = cx + rx * 0.25 + Math.cos(angle) * rx * 0.65;
      my = cy + Math.sin(angle) * ry * 0.68;
    } else {
      // Phase 3: Tightening encirclement spiral around center-right
      const p = (t - 0.55) / 0.45;
      const angle = p * Math.PI * 4.0;
      const radiusScale = 0.72 - 0.48 * p;
      mx = cx + rx * 0.12 + Math.cos(angle) * rx * radiusScale;
      my = cy + Math.sin(angle) * ry * radiusScale;
    }

    await moveMouse(cdp, mx, my, holdLeftButton ? 1 : 0);

    if (withKeyboardP2) {
      const nextIdx = Math.floor((elapsed / 1200) % p2Keys.length);
      if (nextIdx !== activeKeyIdx) {
        if (activeKeyIdx >= 0) {
          await keyEvent(cdp, 'keyUp', p2Keys[activeKeyIdx].key, p2Keys[activeKeyIdx].code);
        }
        await keyEvent(cdp, 'keyDown', p2Keys[nextIdx].key, p2Keys[nextIdx].code);
        activeKeyIdx = nextIdx;
      }
    }

    await sleep(stepMs);
  }

  if (activeKeyIdx >= 0) {
    await keyEvent(cdp, 'keyUp', p2Keys[activeKeyIdx].key, p2Keys[activeKeyIdx].code);
  }
  if (holdLeftButton) {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: Math.round(cx),
      y: Math.round(cy),
      button: 'left',
      buttons: 0,
      clickCount: 1,
    });
  }
}

/**
 * Records a smooth H.264 yuv420p MP4 gameplay clip while simultaneously running
 * an async action callback (e.g. cursor sweeping & encirclement).
 */
export async function recordGameplayVideo(cdp, outMp4Path, { durationMs = 10000, fps = 30, onDuring = null } = {}) {
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  const frames = [];
  let recording = true;
  const startWall = performance.now();

  const offFrame = cdp.on('Page.screencastFrame', (params) => {
    cdp.send('Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {});
    if (!recording) return;
    const tSec = (performance.now() - startWall) / 1000;
    frames.push({
      tSec,
      buf: Buffer.from(params.data, 'base64'),
    });
  });

  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 92,
    maxWidth: 1280,
    maxHeight: 720,
    everyNthFrame: 1,
  });

  // Also grab an immediate initial frame via screenshot as t=0 anchor
  try {
    const initShot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92 });
    frames.push({ tSec: 0, buf: Buffer.from(initShot.data, 'base64') });
  } catch {}

  if (onDuring) {
    await onDuring();
  } else {
    await sleep(durationMs);
  }

  recording = false;
  await cdp.send('Page.stopScreencast').catch(() => {});
  offFrame();

  const actualDurationSec = Math.max(durationMs / 1000, frames.length ? frames[frames.length - 1].tSec : 0);

  if (frames.length < 2) {
    throw new Error(`Too few screencast frames captured (${frames.length})`);
  }

  // Sort by capture time
  frames.sort((a, b) => a.tSec - b.tSec);

  // Resample onto exact fixed-FPS timeline so video plays at real-time speed
  const totalOutFrames = Math.max(1, Math.round(actualDurationSec * fps));

  await new Promise((resolve, reject) => {
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'mjpeg',
      '-r', String(fps),
      '-i', '-',
      '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black,format=yuv420p',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-color_range', 'tv',
      '-preset', 'medium',
      '-crf', '18',
      '-movflags', '+faststart',
      outMp4Path,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });

    let ffErr = '';
    ff.stderr.on('data', (d) => { ffErr += d.toString(); });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}:\n${ffErr.slice(-1500)}`));
    });

    let srcIdx = 0;
    const writeNext = (i) => {
      while (i < totalOutFrames) {
        const targetT = i / fps;
        while (srcIdx + 1 < frames.length && frames[srcIdx + 1].tSec <= targetT) {
          srcIdx++;
        }
        const ok = ff.stdin.write(frames[srcIdx].buf);
        i++;
        if (!ok) {
          ff.stdin.once('drain', () => writeNext(i));
          return;
        }
      }
      ff.stdin.end();
    };
    writeNext(0);
  });

  // Probe resulting MP4
  const probeRaw = execFileSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,pix_fmt,width,height,r_frame_rate,duration',
    '-of', 'json',
    outMp4Path,
  ], { encoding: 'utf8' });

  return {
    path: outMp4Path,
    capturedRawFrames: frames.length,
    outputFrames: totalOutFrames,
    fps,
    probe: JSON.parse(probeRaw).streams?.[0] || {},
  };
}

export async function getFpsStats(cdp) {
  return await evalJS(cdp, `(() => {
    const q = window.__QA__;
    if (!q || !q.frameTimes.length) return { samples: 0, avgFps: 0, minFps: 0, p10Fps: 0 };
    const fts = [...q.frameTimes].sort((a, b) => a - b); // ascending dt
    const avgDt = fts.reduce((a, b) => a + b, 0) / fts.length;
    const p90Dt = fts[Math.floor(fts.length * 0.90)] || avgDt;
    const maxDt = fts[fts.length - 1] || avgDt;
    return {
      samples: fts.length,
      avgFps: Number((1000 / avgDt).toFixed(1)),
      p10Fps: Number((1000 / p90Dt).toFixed(1)),
      minFps: Number((1000 / maxDt).toFixed(1)),
      recentSamples: q.fpsSamples.slice(-10),
      wasmLoads: q.wasmLoads,
    };
  })()`);
}

export async function resetFpsStats(cdp) {
  await evalJS(cdp, `(() => {
    if (window.__QA__) {
      window.__QA__.frameTimes = [];
      window.__QA__.fpsSamples = [];
    }
  })()`);
}

// Inline WebGL2 smoke-test page to validate SwiftShader + screencast + H.264 pipeline
const WEBGL_SMOKE_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>WebGL2 Capture Smoke Test</title>
<style>html,body,canvas{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0b1020;display:block;}</style>
</head>
<body>
<canvas id="c" width="1280" height="720"></canvas>
<script>
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2');
if (!gl) throw new Error('WebGL2 unavailable');
const vs = gl.createShader(gl.VERTEX_SHADER);
gl.shaderSource(vs, \`#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec3 aCol;
out vec3 vCol;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); gl_PointSize = 8.0; vCol = aCol; }\`);
gl.compileShader(vs);
const fs = gl.createShader(gl.FRAGMENT_SHADER);
gl.shaderSource(fs, \`#version 300 es
precision mediump float;
in vec3 vCol; out vec4 frag;
void main(){ vec2 d = gl_PointCoord - 0.5; if(dot(d,d)>0.25) discard; frag = vec4(vCol, 1.0); }\`);
gl.compileShader(fs);
const prog = gl.createProgram();
gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
gl.useProgram(prog);

const N = 2000;
const pos = new Float32Array(N * 2);
const vel = new Float32Array(N * 2);
const col = new Float32Array(N * 3);
for (let i = 0; i < N; i++) {
  const team = i < N / 2 ? 0 : 1;
  pos[i*2] = (team === 0 ? -0.45 : 0.45) + (Math.random() - 0.5) * 0.4;
  pos[i*2+1] = (Math.random() - 0.5) * 0.6;
  col[i*3] = team === 0 ? 0.96 : 0.25;
  col[i*3+1] = team === 0 ? 0.72 : 0.72;
  col[i*3+2] = team === 0 ? 0.18 : 0.98;
}
let mx = 0, my = 0;
window.addEventListener('mousemove', (e) => {
  mx = (e.clientX / window.innerWidth) * 2 - 1;
  my = -(e.clientY / window.innerHeight) * 2 + 1;
});
const pBuf = gl.createBuffer();
const cBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, cBuf);
gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW);
gl.enableVertexAttribArray(1);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

function step(t) {
  for (let i = 0; i < N; i++) {
    const tx = i < N/2 ? mx : Math.cos(t * 0.0012) * 0.45;
    const ty = i < N/2 ? my : Math.sin(t * 0.0017) * 0.45;
    const dx = tx - pos[i*2], dy = ty - pos[i*2+1];
    const d = Math.hypot(dx, dy) + 0.02;
    vel[i*2] = vel[i*2] * 0.95 + (dx / d) * 0.004;
    vel[i*2+1] = vel[i*2+1] * 0.95 + (dy / d) * 0.004;
    pos[i*2] += vel[i*2];
    pos[i*2+1] += vel[i*2+1];
  }
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0.06, 0.08, 0.14, 1.0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
  gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.POINTS, 0, N);
  requestAnimationFrame(step);
}
requestAnimationFrame(step);
</script>
</body>
</html>`;

async function runSmokeTest() {
  const outDir = path.join(os.tmpdir(), 'swarm-qa-smoke');
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await startStaticServer(REPO_ROOT, {
    '/__qa_webgl_smoke.html': { contentType: 'text/html; charset=utf-8', body: WEBGL_SMOKE_HTML },
  });
  const browser = await launchChromium();
  try {
    // 1. Test root index.html
    await navigate(browser.cdp, `${srv.baseUrl}/index.html`, 1000);
    const hubInfo = await inspectPage(browser.cdp);
    const hubShot = await captureScreenshot(browser.cdp, path.join(outDir, 'hub-index.png'));

    // 2. Test WebGL2 rendering + mouse sweeping + MP4 screencast recording
    await navigate(browser.cdp, `${srv.baseUrl}/__qa_webgl_smoke.html`, 600);
    await resetFpsStats(browser.cdp);
    const webglInfo = await inspectPage(browser.cdp);
    const videoInfo = await recordGameplayVideo(
      browser.cdp,
      path.join(outDir, 'webgl-smoke.mp4'),
      {
        durationMs: 3500,
        fps: 30,
        onDuring: () => runManeuverScript(browser.cdp, { durationMs: 3500 }),
      }
    );
    const webglShot = await captureScreenshot(browser.cdp, path.join(outDir, 'webgl-smoke.png'));
    const fps = await getFpsStats(browser.cdp);

    console.log(JSON.stringify({
      ok: browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0,
      hubTitle: hubInfo.title,
      hubShot,
      webglInfo: webglInfo.webglInfo,
      webglShot,
      videoInfo,
      fps,
      telemetry: browser.telemetry,
    }, null, 2));
  } finally {
    await browser.cleanup();
    srv.server.close();
  }
}

async function runInspect(relUrl) {
  const srv = await startStaticServer(REPO_ROOT);
  const browser = await launchChromium();
  try {
    await navigate(browser.cdp, `${srv.baseUrl}${relUrl.startsWith('/') ? '' : '/'}${relUrl}`, 1500);
    const info = await inspectPage(browser.cdp);
    console.log(JSON.stringify({ info, telemetry: browser.telemetry }, null, 2));
  } finally {
    await browser.cleanup();
    srv.server.close();
  }
}

export async function selectOption(cdp, selector, value) {
  return await evalJS(cdp, `(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

export async function runPlan(planPath) {
  const plan = JSON.parse(fs.readFileSync(planPath, 'utf8'));
  const outDir = path.resolve(REPO_ROOT, plan.outDir || 'media/round-01/captures');
  fs.mkdirSync(outDir, { recursive: true });
  const srv = await startStaticServer(REPO_ROOT);
  const browser = await launchChromium();
  const results = {
    entry: plan.entry || 'unknown',
    round: plan.round || '01',
    steps: [],
    screenshots: [],
    videos: [],
    fps: null,
    webglInfo: null,
  };

  try {
    for (const step of plan.steps || []) {
      const rec = { action: step.action, label: step.label || '' };
      if (step.action === 'navigate') {
        const rel = step.url.startsWith('/') ? step.url : `/${step.url}`;
        await navigate(browser.cdp, `${srv.baseUrl}${rel}`, step.waitMs ?? 1200);
        const info = await inspectPage(browser.cdp);
        results.webglInfo = info.webglInfo;
        rec.title = info.title;
        rec.wasmLoads = info.qa?.wasmLoads || [];
      } else if (step.action === 'wait') {
        await sleep(step.ms ?? 1000);
      } else if (step.action === 'screenshot') {
        const outPath = path.join(outDir, step.file);
        await captureScreenshot(browser.cdp, outPath);
        results.screenshots.push(outPath);
        rec.file = outPath;
      } else if (step.action === 'clickSelector') {
        rec.ok = await clickBySelector(browser.cdp, step.selector);
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'clickText') {
        rec.clicked = await clickByText(browser.cdp, step.pattern);
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'clickAt') {
        await clickAt(browser.cdp, step.x, step.y, step.button || 'left');
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'selectOption') {
        rec.ok = await selectOption(browser.cdp, step.selector, step.value);
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'pressKey') {
        await keyEvent(browser.cdp, 'keyDown', step.key, step.code || step.key);
        await sleep(step.holdMs ?? 60);
        await keyEvent(browser.cdp, 'keyUp', step.key, step.code || step.key);
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'eval') {
        rec.value = await evalJS(browser.cdp, step.expression);
        if (step.waitMs) await sleep(step.waitMs);
      } else if (step.action === 'resetFps') {
        await resetFpsStats(browser.cdp);
      } else if (step.action === 'measureFps') {
        rec.fps = await getFpsStats(browser.cdp);
        results.fps = rec.fps;
      } else if (step.action === 'inspect') {
        rec.info = await inspectPage(browser.cdp);
      } else if (step.action === 'maneuver') {
        await runManeuverScript(browser.cdp, {
          durationMs: step.durationMs ?? 4000,
          holdLeftButton: !!step.holdLeftButton,
          withKeyboardP2: !!step.withKeyboardP2,
        });
      } else if (step.action === 'recordVideo') {
        const outMp4 = path.join(outDir, step.file);
        const midShotFile = step.midScreenshot ? path.join(outDir, step.midScreenshot) : null;
        const durationMs = step.durationMs ?? 10000;
        const vInfo = await recordGameplayVideo(browser.cdp, outMp4, {
          durationMs,
          fps: step.fps ?? 30,
          onDuring: async () => {
            if (midShotFile) {
              const half = Math.floor(durationMs * 0.55);
              await runManeuverScript(browser.cdp, {
                durationMs: half,
                holdLeftButton: !!step.holdLeftButton,
                withKeyboardP2: !!step.withKeyboardP2,
              });
              await captureScreenshot(browser.cdp, midShotFile);
              results.screenshots.push(midShotFile);
              await runManeuverScript(browser.cdp, {
                durationMs: durationMs - half,
                holdLeftButton: !!step.holdLeftButton,
                withKeyboardP2: !!step.withKeyboardP2,
              });
            } else {
              await runManeuverScript(browser.cdp, {
                durationMs,
                holdLeftButton: !!step.holdLeftButton,
                withKeyboardP2: !!step.withKeyboardP2,
              });
            }
          },
        });
        results.videos.push(vInfo);
        rec.video = vInfo;
      }
      results.steps.push(rec);
    }

    if (!results.fps) {
      results.fps = await getFpsStats(browser.cdp);
    }
    results.telemetry = browser.telemetry;
    results.ok = browser.telemetry.consoleErrors.length === 0 && browser.telemetry.pageErrors.length === 0 && browser.telemetry.networkErrors.length === 0;

    if (plan.reportFile) {
      const repPath = path.join(outDir, plan.reportFile);
      fs.writeFileSync(repPath, JSON.stringify(results, null, 2));
      results.reportPath = repPath;
    }
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.cleanup();
    srv.server.close();
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) out[k] = true;
      else { out[k] = next; i++; }
    }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const args = parseArgs(process.argv.slice(2));
  if (args.smoke) {
    runSmokeTest().catch((e) => { console.error(e); process.exit(1); });
  } else if (args.inspect) {
    runInspect(args.url || '/index.html').catch((e) => { console.error(e); process.exit(1); });
  } else if (args.plan) {
    runPlan(args.plan).catch((e) => { console.error(e); process.exit(1); });
  } else {
    console.log('Usage:\n  node rounds/tools/capture_harness.mjs --smoke\n  node rounds/tools/capture_harness.mjs --inspect --url /v1/index.html\n  node rounds/tools/capture_harness.mjs --plan path/to/plan.json');
  }
}
