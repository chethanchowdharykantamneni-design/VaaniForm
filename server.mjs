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
// Safety: listens on 127.0.0.1 only; proxy calls are accepted only from the app's own
// pages (same origin), so another website cannot spend the credits; dotfiles (.env),
// .git, node_modules and package files are never served.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8765;
const HOST = '127.0.0.1';
const KEY = process.env.SARVAM_API_KEY || '';
const SARVAM = 'https://api.sarvam.ai';
const MAX_BODY = 25 * 1024 * 1024;   // a phone photo or a short PDF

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

const HIDDEN = new Set(['node_modules', 'package.json', 'package-lock.json', 'server.mjs', 'start.command', 'stt-first-call.mjs']);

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
  if (origin) return ours.includes(origin);
  return req.headers['sec-fetch-site'] === 'same-origin';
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
  if (!fromOurPage(req)) return send(res, 403, 'Only VaaniForm pages may use this');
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
  const urlPath = new URL(req.url, `http://${HOST}`).pathname;
  if (urlPath === '/sarvam/status') return sendJson(res, 200, { ready: Boolean(KEY) });
  if (ROUTES[urlPath]) return proxy(req, res, ROUTES[urlPath]);
  return serveFile(req, res, urlPath);
});

server.listen(PORT, HOST, () => {
  console.log(`VaaniForm at http://localhost:${PORT}/  (Sarvam key ${KEY ? 'loaded from .env' : 'NOT set: add SARVAM_API_KEY to .env'})`);
});
