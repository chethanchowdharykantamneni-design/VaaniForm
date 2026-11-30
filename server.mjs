// VaaniForm — local server: serves the app and forwards Sarvam AI calls, adding the key
// from .env so it never reaches the browser.
//
// Run: node --env-file=.env server.mjs        (start.command does this)
//
//   GET  /sarvam/status          → { ready: true|false }   (never the key)
//   POST /sarvam/text-to-speech  → https://api.sarvam.ai/text-to-speech  (JSON)
//   POST /sarvam/speech-to-text  → https://api.sarvam.ai/speech-to-text  (multipart audio)
//   POST /sarvam/translate       → https://api.sarvam.ai/translate       (JSON)
//   POST /sarvam/transliterate   → https://api.sarvam.ai/transliterate   (JSON)
//   POST /sarvam/v2/chat/completions → https://api.sarvam.ai/v2/chat/completions (gemma4 reads form photos)
//
// Safety: listens on 127.0.0.1 only (in Docker, HOST=0.0.0.0 inside the container); proxy calls are accepted only from the app's own
// pages (same origin), so another website cannot spend the credits; dotfiles (.env),
// .git, node_modules and package files are never served.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8765;
// 127.0.0.1 on a Mac; docker-compose.yml sets HOST=0.0.0.0 so the container's port can be opened.
const HOST = process.env.HOST || '127.0.0.1';
// The placeholder from .env.example ("your_sarvam_api_key_here") counts as no key.
const KEY = /^your[_-]/i.test(process.env.SARVAM_API_KEY || '') ? '' : (process.env.SARVAM_API_KEY || '').trim();
const SARVAM = 'https://api.sarvam.ai';
const MAX_BODY = 25 * 1024 * 1024;   // a phone photo or a short PDF
// share.command sets this: the app is also reachable through a Cloudflare quick tunnel
// (https://….trycloudflare.com), so phones can open it. Anyone with that link can use the
// Sarvam key through this server, so requests are limited per minute.
const TUNNEL = process.env.VAANIFORM_TUNNEL === '1';
const LIMIT_PER_MIN = Number(process.env.VAANIFORM_LIMIT) || (TUNNEL ? 90 : 240);

// Exact paths only: anything else is refused.
const ROUTES = {
  '/sarvam/text-to-speech': '/text-to-speech',
  '/sarvam/speech-to-text': '/speech-to-text',
  '/sarvam/translate': '/translate',
  '/sarvam/transliterate': '/transliterate',
  '/sarvam/v2/chat/completions': '/v2/chat/completions',   // gemma4: reads form photos
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const HIDDEN = new Set(['node_modules', 'package.json', 'package-lock.json', 'server.mjs', 'start.command', 'share.command', 'stt-first-call.mjs']);

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8');
}

// Same-origin only: the browser sets Origin (or Sec-Fetch-Site) on these POSTs.
function fromOurPage(req) {
  const origin = req.headers.origin;
  const ours = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
  if (origin && ours.includes(origin)) return true;
  // The app's own page at whatever address the server was opened by (Docker: http://<host>:3000).
  if (origin && origin === 'http://' + req.headers.host && req.headers['sec-fetch-site'] !== 'cross-site') return true;
  // Through a tunnel (Cloudflare, localhost.run): only the app's own page at that https link.
  if (TUNNEL && origin && /^https:\/\/[a-z0-9.-]+$/.test(origin)) {
    const site = req.headers['sec-fetch-site'];
    if (site) return site === 'same-origin';
    // Older Safari and some in-app browsers (WhatsApp, Instagram) send no Sec-Fetch-Site:
    // then the Origin must be this very link.
    return origin === 'https://' + (req.headers['x-forwarded-host'] || req.headers.host);
  }
  if (origin) return false;
  return req.headers['sec-fetch-site'] === 'same-origin';
}

// At most LIMIT_PER_MIN Sarvam requests a minute from each visitor (and 4× that in all).
const hits = new Map();   // visitor → [timestamps]
function overLimit(req) {
  const now = Date.now();
  const who = req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket.remoteAddress || 'local';
  const keep = (list) => list.filter((t) => now - t < 60000);
  const mine = keep(hits.get(who) || []);
  const all = keep(hits.get('*') || []);
  if (mine.length >= LIMIT_PER_MIN || all.length >= LIMIT_PER_MIN * 4) return true;
  mine.push(now);
  all.push(now);
  hits.set(who, mine);
  hits.set('*', all);
  if (hits.size > 500) for (const k of hits.keys()) { if (k !== '*') { hits.delete(k); break; } }
  return false;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function proxy(req, res, target, method = 'POST') {
  if (req.method !== method) return send(res, 405, method + ' only');
  if (!fromOurPage(req)) {
    console.log(`${new Date().toISOString()} ${req.url} → 403 refused (origin ${req.headers.origin || 'none'}, fetch-site ${req.headers['sec-fetch-site'] || 'none'})`);
    return send(res, 403, 'Only VaaniForm pages may use this');
  }
  if (overLimit(req)) return sendJson(res, 429, { error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } });
  if (!KEY) return sendJson(res, 503, { error: { code: 'no_key', message: 'SARVAM_API_KEY is not set in .env' } });
  let body;
  if (method === 'POST') {
    try { body = await readBody(req); } catch (e) { return send(res, e.status || 400, 'Bad request body'); }
  }
  try {
    const headers = { 'api-subscription-key': KEY };
    if (method === 'POST') headers['content-type'] = req.headers['content-type'] || 'application/json';
    const upstream = await fetch(SARVAM + target, { method, headers, body });
    const out = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') || 'application/json',
      'cache-control': 'no-store',
    });
    res.end(out);
    console.log(`${new Date().toISOString()} ${target} → ${upstream.status}`);
  } catch (e) {
    console.error(`${target} failed: ${e.message}`);
    sendJson(res, 502, { error: { code: 'upstream_unreachable', message: 'Could not reach Sarvam AI' } });
  }
}

function serveFile(req, res, urlPath) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch (e) { return send(res, 400, 'Bad path'); }
  if (rel === '/') rel = '/index.html';
  const parts = rel.split('/').filter(Boolean);
  if (parts.some((p) => p.startsWith('.') || HIDDEN.has(p))) return send(res, 404, 'Not found');
  const file = path.resolve(ROOT, ...parts);
  if (!file.startsWith(ROOT + path.sep)) return send(res, 404, 'Not found');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  // A malformed address (bots send things like "//") gets a 400, never a crash.
  let urlPath;
  try { urlPath = new URL(req.url, 'http://localhost').pathname; } catch { return send(res, 400, 'Bad request'); }
  if (urlPath === '/sarvam/status') return sendJson(res, 200, { ready: Boolean(KEY) });
  if (ROUTES[urlPath]) return proxy(req, res, ROUTES[urlPath]);
  return serveFile(req, res, urlPath);
});

server.listen(PORT, HOST, () => {
  console.log(`VaaniForm at http://localhost:${PORT}/  (Sarvam key ${KEY ? 'loaded' : 'NOT set: the app works, but voice and AI features need SARVAM_API_KEY in .env'})`);
  if (TUNNEL) console.log(`Phone link mode: at most ${LIMIT_PER_MIN} Sarvam requests a minute per visitor.`);
});
