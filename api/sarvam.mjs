// VaaniForm on Vercel: passes the app's Sarvam AI calls on with the key, as server.mjs does
// on a Mac. The key is SARVAM_API_KEY in the Vercel project's Environment Variables: it is
// never in the code and never reaches the browser. vercel.json sends /sarvam/* here.

const SARVAM = 'https://api.sarvam.ai';
const KEY = () => process.env.SARVAM_API_KEY || '';
const MAX_BODY = 4 * 1024 * 1024;   // Vercel's limit is 4.5 MB; a form photo is well under 1 MB
const LIMIT_PER_MIN = Number(process.env.VAANIFORM_LIMIT) || 90;

// Exact paths only: anything else is refused.
const ROUTES = {
  'text-to-speech': '/text-to-speech',
  'speech-to-text': '/speech-to-text',
  'translate': '/translate',
  'transliterate': '/transliterate',
  'v2/chat/completions': '/v2/chat/completions',   // gemma4: reads form photos, help, spellings
};

const json = (status, obj) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

function pathOf(request) {
  const url = new URL(request.url);
  return (url.searchParams.get('path') || url.pathname.replace(/^\/(api\/)?sarvam\/?/, '')).replace(/^\/+|\/+$/g, '');
}

// Only VaaniForm's own page may use the key: browsers say where a request comes from.
function fromOurPage(request) {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (!origin) return site === 'same-origin';
  if (site) return site === 'same-origin';
  // Older Safari and some in-app browsers (WhatsApp, Instagram) send no Sec-Fetch-Site.
  return origin === 'https://' + (request.headers.get('x-forwarded-host') || request.headers.get('host'));
}

// At most LIMIT_PER_MIN calls a minute from each visitor (counted per running copy of this function).
const hits = new Map();
function overLimit(request) {
  const who = String(request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const mine = (hits.get(who) || []).filter((t) => now - t < 60000);
  if (mine.length >= LIMIT_PER_MIN) return true;
  mine.push(now);
  hits.set(who, mine);
  if (hits.size > 1000) hits.delete(hits.keys().next().value);
  return false;
}

export async function GET(request) {
  if (pathOf(request) === 'status') return json(200, { ready: Boolean(KEY()) });
  return json(405, { error: { code: 'post_only', message: 'POST only' } });
}

export async function POST(request) {
  const target = ROUTES[pathOf(request)];
  if (!target) return json(404, { error: { code: 'not_found', message: 'Unknown Sarvam call' } });
  if (!fromOurPage(request)) {
    console.log(`${pathOf(request)} → 403 refused (origin ${request.headers.get('origin') || 'none'}, fetch-site ${request.headers.get('sec-fetch-site') || 'none'})`);
    return new Response('Only VaaniForm pages may use this', { status: 403, headers: { 'cache-control': 'no-store' } });
  }
  if (overLimit(request)) return json(429, { error: { code: 'rate_limited', message: 'Too many requests. Wait a minute and try again.' } });
  if (!KEY()) return json(503, { error: { code: 'no_key', message: 'SARVAM_API_KEY is not set in Vercel' } });
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY) return json(413, { error: { code: 'too_large', message: 'Too large' } });
  try {
    const upstream = await fetch(SARVAM + target, {
      method: 'POST',
      headers: { 'api-subscription-key': KEY(), 'content-type': request.headers.get('content-type') || 'application/json' },
      body,
    });
    console.log(`${target} → ${upstream.status}`);
    return new Response(await upstream.arrayBuffer(), {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' },
    });
  } catch (e) {
    console.error(`${target} failed: ${e.message}`);
    return json(502, { error: { code: 'upstream_unreachable', message: 'Could not reach Sarvam AI' } });
  }
}
