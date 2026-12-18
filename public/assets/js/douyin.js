/*
 * Douyin share-link downloader.
 *
 * Strategy:
 *  1. Extract the share URL / aweme id from the pasted text (share text often
 *     wraps the link in extra copy, e.g. "7.43 复制打开抖音…").
 *  2. Ask the Cloudflare Pages Function at /api/douyin for the video info.
 *  3. If the function is unavailable (plain static hosting), fall back to
 *     fetching the iesdouyin share page through public CORS proxies and
 *     parsing window._ROUTER_DATA in the browser.
 *  4. The mp4 itself is served by the Douyin CDN with Access-Control-Allow-Origin: *,
 *     so playback and blob download both work from any origin.
 */

const input = document.querySelector('#douyin-input');
const parseBtn = document.querySelector('#douyin-parse');
const clearBtn = document.querySelector('#douyin-clear');
const message = document.querySelector('#douyin-message');
const result = document.querySelector('#douyin-result');
const video = document.querySelector('#douyin-video');
const titleEl = document.querySelector('#douyin-title');
const metaEl = document.querySelector('#douyin-meta');
const statsEl = document.querySelector('#douyin-stats');
const openLink = document.querySelector('#douyin-open');
const downloadBtn = document.querySelector('#douyin-download');
const dlMessage = document.querySelector('#douyin-dl-message');

const PROXIES = [
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
  (url) => `https://test.cors.workers.dev/?${url}`,
];

let current = null;

/* ---------- parsing helpers ---------- */

function extractShare(text) {
  const urlMatch = text.match(/https?:\/\/[^\s，。、"'<>]+/);
  const url = urlMatch ? urlMatch[0] : '';
  const sources = [url, text];
  const patterns = [
    /\/video\/(\d{8,})/,
    /modal_id=(\d{8,})/,
    /aweme_id=(\d{8,})/,
    /item_ids=(\d{8,})/,
    /share\/video\/(\d{8,})/,
  ];
  let id = '';
  for (const source of sources) {
    for (const pattern of patterns) {
      const match = source.match(pattern);
      if (match) { id = match[1]; break; }
    }
    if (id) break;
  }
  return { url, id };
}

function buildInfo(item) {
  const v = item.video || {};
  const uri = (v.play_addr && v.play_addr.uri) || '';
  const wm = (v.play_addr && v.play_addr.url_list && v.play_addr.url_list[0]) || '';
  const stats = item.statistics || {};
  const author = item.author || {};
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
    playUrl: uri ? `https://aweme.snssdk.com/aweme/v1/play/?video_id=${uri}&ratio=1080p&line=0` : wm,
    playWmUrl: wm,
    pageUrl: `https://www.douyin.com/video/${item.aweme_id || ''}`,
  };
}

function parseRouterData(html) {
  let match = html.match(/window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\})\s*<\/script>/);
  if (match) {
    try { return JSON.parse(match[1]); } catch { /* try the next shape */ }
  }
  match = html.match(/window\._RENDER_DATA\s*=\s*"([^"]+)"/);
  if (match) {
    try { return JSON.parse(decodeURIComponent(match[1])); } catch { /* give up */ }
  }
  return null;
}

function itemFromRouterData(data) {
  if (!data || !data.loaderData) return null;
  // loaderData keys look like `video_layout` / `video_(id)/page`; pick the
  // entry that actually carries videoInfoRes.
  for (const key of Object.keys(data.loaderData)) {
    const res = data.loaderData[key] && data.loaderData[key].videoInfoRes;
    const list = res && res.item_list;
    if (list && list[0]) return list[0];
  }
  return null;
}

function parseShareHtml(html) {
  const item = itemFromRouterData(parseRouterData(html));
  return item ? buildInfo(item) : null;
}

async function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- data fetching ---------- */

async function viaFunction({ url, id }) {
  const params = new URLSearchParams();
  if (id) params.set('id', id);
  else if (url) params.set('url', url);
  else return null;
  try {
    const res = await fetchWithTimeout(`/api/douyin?${params}`, 15000);
    if (!res.ok) return null;
    const data = await res.json();
    return (data && data.ok && data.info) ? data.info : null;
  } catch {
    return null;
  }
}

/* Resolve a v.douyin.com short link to its aweme id via microlink
   (CORS-friendly and fast), so the proxies below only have to fetch the
   share page itself instead of following the redirect chain. */
async function resolveShortLink(url) {
  try {
    const res = await fetchWithTimeout(`https://api.microlink.io/?url=${encodeURIComponent(url)}`, 15000);
    if (!res.ok) return '';
    const data = await res.json();
    const candidates = [
      (data && data.data && data.data.url) || '',
      ...((data && data.redirects) || []).map((r) => (r && r.url) || ''),
    ];
    for (const candidate of candidates) {
      const match = candidate.match(/\/video\/(\d{8,})/);
      if (match) return match[1];
    }
  } catch { /* ignore */ }
  return '';
}

async function viaProxies({ url, id }) {
  if (!id && url) id = await resolveShortLink(url);
  const target = id
    ? `https://www.iesdouyin.com/share/video/${id}/`
    : url;
  if (!target) return null;
  for (const proxy of PROXIES) {
    try {
      const res = await fetchWithTimeout(proxy(target), 25000);
      if (!res.ok) continue;
      const html = await res.text();
      const info = parseShareHtml(html);
      if (info) return info;
    } catch { /* try the next proxy */ }
  }
  return null;
}

async function fetchVideoInfo(text) {
  const share = extractShare(text);
  if (!share.url && !share.id) return null;
  return (await viaFunction(share)) || (await viaProxies(share));
}

/* ---------- rendering ---------- */

function formatDuration(ms) {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

function formatCount(count) {
  if (count >= 10000) return `${(count / 10000).toFixed(1)}万`;
  return String(count);
}

function setMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle('message--error', isError);
}

function render(info) {
  current = info;
  const playUrl = info.playUrl || info.playWmUrl;

  if (playUrl) {
    video.hidden = false;
    video.src = playUrl;
    if (info.cover) video.poster = info.cover;
  } else {
    video.hidden = true;
    video.removeAttribute('src');
  }

  titleEl.textContent = info.desc || `抖音视频 ${info.id}`;

  const metaParts = [];
  if (info.author) metaParts.push(`@${info.author}`);
  if (info.duration) metaParts.push(formatDuration(info.duration));
  if (info.width && info.height) metaParts.push(`${info.width}×${info.height}`);
  metaEl.textContent = metaParts.join(' · ');

  const statParts = [];
  const stats = info.stats || {};
  if (stats.digg) statParts.push(`点赞 ${formatCount(stats.digg)}`);
  if (stats.comment) statParts.push(`评论 ${formatCount(stats.comment)}`);
  if (stats.share) statParts.push(`分享 ${formatCount(stats.share)}`);
  statsEl.textContent = statParts.join(' · ');

  openLink.href = info.pageUrl;
  dlMessage.textContent = '';
  result.hidden = false;
}

/* If the no-watermark endpoint fails for this video, retry with the
   watermark URL from the share page. */
video.addEventListener('error', () => {
  if (!current || !current.playWmUrl) return;
  const candidate = new URL(current.playWmUrl, location.href).href;
  if (!video.currentSrc.endsWith(candidate) && video.src !== candidate) {
    video.src = current.playWmUrl;
  }
});

/* ---------- actions ---------- */

async function parse() {
  const text = input.value.trim();
  if (!text) {
    setMessage('请粘贴抖音分享链接或口令。', true);
    return;
  }
  parseBtn.disabled = true;
  setMessage('解析中…');
  const info = await fetchVideoInfo(text);
  parseBtn.disabled = false;
  if (info) {
    setMessage('');
    render(info);
    if (!info.playUrl && !info.playWmUrl) {
      setMessage('这条分享是图文内容，没有可下载的视频。');
    }
  } else {
    setMessage('没有解析出视频。请确认链接完整（支持 v.douyin.com 短链和抖音口令），或稍后重试。', true);
    result.hidden = true;
    current = null;
  }
}

async function download() {
  if (!current) return;
  const source = current.playUrl || current.playWmUrl;
  if (!source) return;
  downloadBtn.disabled = true;
  dlMessage.textContent = '正在获取视频…';
  try {
    const res = await fetchWithTimeout(source, 120000);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    let blob;
    if (total && res.body) {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        dlMessage.textContent = `下载中… ${Math.round((received / total) * 100)}%`;
      }
      blob = new Blob(chunks, { type: 'video/mp4' });
    } else {
      blob = await res.blob();
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(current.desc || current.id || 'douyin').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 40) || 'douyin'}.mp4`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    dlMessage.textContent = '已开始保存';
  } catch {
    window.open(source, '_blank', 'noopener');
    dlMessage.textContent = '已在新标签页打开，可右键另存为。';
  } finally {
    downloadBtn.disabled = false;
  }
}

parseBtn.addEventListener('click', parse);
clearBtn.addEventListener('click', () => {
  input.value = '';
  setMessage('');
  result.hidden = true;
  current = null;
  video.removeAttribute('src');
});
downloadBtn.addEventListener('click', download);
input.addEventListener('paste', () => setTimeout(parse, 60));
