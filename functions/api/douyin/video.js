/*
 * Cloudflare Pages Function: GET /api/douyin/video?u=<play url>
 *
 * Streams the Douyin video through our own origin so the download link is
 * same-origin: the browser honours the `download` attribute (no new tab) and
 * there is no CORS / Referer problem with the CDN.
 */

const UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

const ALLOWED_DOMAINS = [
  'douyinvod.com',
  'snssdk.com',
  'ixigua.com',
  'douyin.com',
  'zjcdn.com',
  'bytecdn.com',
  'byteimg.com',
];

function allowedHost(hostname) {
  return ALLOWED_DOMAINS.some(
    (d) => hostname === d || hostname.endsWith(`.${d}`)
  );
}

function respond(status, body, headers) {
  return new Response(body, { status, headers });
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const target = url.searchParams.get('u') || '';
  const requestedName = url.searchParams.get('name') || 'douyin.mp4';
  const filename = (requestedName
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100) || 'douyin.mp4');
  const name = /\.mp4$/i.test(filename) ? filename : `${filename}.mp4`;
  const asciiFilename = name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'douyin.mp4';

  let upstream;
  try {
    upstream = new URL(target);
  } catch {
    return respond(400, 'bad url', { 'content-type': 'text/plain; charset=utf-8' });
  }
  if (!allowedHost(upstream.hostname)) {
    return respond(400, 'host not allowed', { 'content-type': 'text/plain; charset=utf-8' });
  }

  const headers = { 'user-agent': UA };
  const range = request.headers.get('range');
  if (range) headers.range = range;

  let res;
  try {
    res = await fetch(upstream.toString(), { headers, redirect: 'follow' });
  } catch {
    return respond(502, 'upstream fetch failed', { 'content-type': 'text/plain; charset=utf-8' });
  }

  const out = new Headers();
  out.set('content-type', res.headers.get('content-type') || 'video/mp4');
  const length = res.headers.get('content-length');
  if (length) out.set('content-length', length);
  const contentRange = res.headers.get('content-range');
  if (contentRange) out.set('content-range', contentRange);
  out.set('accept-ranges', 'bytes');
  out.set('cache-control', 'public, max-age=300');
  out.set(
    'content-disposition',
    `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(name)}`
  );

  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers: out,
  });
}

export async function onRequestHead(context) {
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status, headers: res.headers });
}
