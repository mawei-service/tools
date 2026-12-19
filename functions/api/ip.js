/*
 * Cloudflare Pages Function: GET /api/ip[?domain=<domain>]
 *
 * Returns one JSON payload with:
 *  - the visitor's egress IP (cf-connecting-ip, fallback x-forwarded-for /
 *    ip-api auto-detect for local dev or proxy chains),
 *  - geo + ISP info for that IP (ip-api.com, fallback cf-ipcountry header),
 *  - DNS records (A / AAAA / CNAME / MX / NS / TXT) for the requested
 *    domain via Cloudflare DoH (cloudflare-dns.com), with one retry.
 */

const DNS_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT'];

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  });
}

function clientIp(request) {
  const cf = (request.headers.get('cf-connecting-ip') || '').trim();
  if (cf) return cf;
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0].trim();
    if (first) return first;
  }
  return '';
}

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip.startsWith('127.') || ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const n = Number(m[1]);
    return n >= 16 && n <= 31;
  }
  return false;
}

async function publicIpViaIpApi() {
  try {
    const res = await fetch('http://ip-api.com/json/?fields=query');
    if (!res.ok) return '';
    const data = await res.json();
    return (data && data.query) || '';
  } catch {
    return '';
  }
}

async function lookupGeo(ip) {
  if (!ip) return null;
  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}` +
        '?fields=status,country,countryCode,regionName,city,isp,org,as,timezone,lat,lon'
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || data.status !== 'success') return null;
    return {
      country: data.country || '',
      countryCode: data.countryCode || '',
      region: data.regionName || '',
      city: data.city || '',
      isp: data.isp || '',
      org: data.org || '',
      asn: data.as || '',
      timezone: data.timezone || '',
      lat: typeof data.lat === 'number' ? data.lat : null,
      lon: typeof data.lon === 'number' ? data.lon : null,
    };
  } catch {
    return null;
  }
}

async function queryDns(domain, type) {
  let lastError = null;
  // One retry: the local workerd runtime occasionally drops TLS connections.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
        { headers: { accept: 'application/dns-json' } }
      );
      if (!res.ok) return { type, status: res.status, values: [] };
      const data = await res.json();
      return {
        type,
        status: typeof data.Status === 'number' ? data.Status : 0,
        values: (data.Answer || []).map((answer) => answer.data),
      };
    } catch (err) {
      lastError = err;
    }
  }
  return {
    type,
    status: -1,
    values: [],
    error: `${lastError && lastError.name}: ${lastError && lastError.message}`,
  };
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const rawDomain = (url.searchParams.get('domain') || '')
    .trim()
    .replace(/\.$/, '')
    .toLowerCase();
  const domain = rawDomain || url.hostname;

  let ip = clientIp(request);
  if (isPrivateIp(ip)) {
    // Local dev or proxy chain: fall back to ip-api's view of the caller.
    const detected = await publicIpViaIpApi();
    if (detected) ip = detected;
  }

  let geo = await lookupGeo(ip);
  if (!geo) {
    const cc = (request.headers.get('cf-ipcountry') || '').trim();
    if (cc && cc !== 'XX' && cc !== 'T1') geo = { countryCode: cc };
  }

  const dns = await Promise.all(DNS_TYPES.map((t) => queryDns(domain, t)));

  return json({ ok: true, domain, ip, geo, dns });
}