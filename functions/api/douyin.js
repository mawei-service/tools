/*
 * Cloudflare Pages Function: GET /api/douyin?id=<aweme_id> | url=<share url>
 *
 * Fetches the iesdouyin share page server-side (no CORS), parses
 * window._ROUTER_DATA, and returns a small JSON payload the frontend uses
 * for preview and download. Short links (v.douyin.com/...) are resolved
 * by following redirects.
 */

const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function json(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'public, max-age=300' },
  });
}

function extractId(raw) {
  const patterns = [
    /\/video\/(\d{8,})/,
    /modal_id=(\d{8,})/,
    /aweme_id=(\d{8,})/,
    /item_ids=(\d{8,})/,
    /share\/video\/(\d{8,})/,
  ];
  for (const pattern of patterns) {
    const match = raw.match(pattern);
    if (match) return match[1];
  }
  return '';
}

function buildInfo(item) {
  const v = item.video || {};
  const uri = (v.play_addr && v.play_addr.uri) || '';
  const wm = (v.play_addr && v.play_addr.url_list && v.play_addr.url_list[0]) || '';
  const stats = item.statistics || {};
  const author = item.author || {};
  // Multiple play endpoints: the CDN occasionally rejects one signed URL
  // with a 403, so the frontend cycles through the candidates.
  const candidates = [];
  if (uri) {
    candidates.push(
      `https://aweme.snssdk.com/aweme/v1/play/?video_id=${uri}&ratio=1080p&line=0`,
      `https://www.iesdouyin.com/aweme/v1/play/?video_id=${uri}&ratio=1080p&line=0`,
      `https://www.douyin.com/aweme/v1/play/?video_id=${uri}&ratio=1080p&line=0`,
      `https://aweme.snssdk.com/aweme/v1/play/?video_id=${uri}&ratio=720p&line=0`
    );
  }
  if (wm) candidates.push(wm);
  const uniq = [...new Set(candidates)];
  return {
    id: item.aweme_id || '',
    desc: item.desc || '',
    author: author.nickname || '',
    cover: (v.cover && v.cover.url_list && v.cover.url_list[0]) || '',
    duration: v.duration || item.duration || 0,
    width: v.width || 0,
    height: v.height || 0,
    stats: {
      digg: stats.digg_count || 0,
      comment: stats.comment_count || 0,
      share: stats.share_count || 0,
    },
    playUrl: uniq[0] || '',
    playWmUrl: wm,
    candidates: uniq,
    pageUrl: `https://www.douyin.com/video/${item.aweme_id || ''}`,
  };
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  let awemeId = url.searchParams.get('id') || '';
  const raw = url.searchParams.get('url') || '';

  if (!awemeId && raw) {
    awemeId = extractId(raw);
    if (!awemeId) {
      // Short link: resolve the redirect to discover the aweme id.
      try {
        const res = await fetch(raw, {
          redirect: 'follow',
          headers: { 'user-agent': MOBILE_UA },
        });
        awemeId = extractId(res.url);
      } catch {
        // fall through to the 404 below
      }
    }
  }

  if (!awemeId) return json({ ok: false, error: '未找到视频 ID' }, 404);

  let html;
  try {
    const res = await fetch(`https://www.iesdouyin.com/share/video/${awemeId}/`, {
      headers: { 'user-agent': MOBILE_UA },
    });
    if (!res.ok) return json({ ok: false, error: `抖音返回 ${res.status}` }, 502);
    html = await res.text();
  } catch {
    return json({ ok: false, error: '请求抖音失败' }, 502);
  }

  const match = html.match(/window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
  if (!match) return json({ ok: false, error: '页面结构变化' }, 502);

  let data;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return json({ ok: false, error: '数据解析失败' }, 502);
  }

  const loader = data.loaderData || {};
  // loaderData keys look like `video_layout` / `video_(id)/page`; pick the
  // entry that actually carries videoInfoRes.
  let item = null;
  for (const key of Object.keys(loader)) {
    const list = loader[key] && loader[key].videoInfoRes && loader[key].videoInfoRes.item_list;
    if (list && list[0]) { item = list[0]; break; }
  }
  if (!item) return json({ ok: false, error: '没有视频数据' }, 404);

  return json({ ok: true, info: buildInfo(item) });
}
