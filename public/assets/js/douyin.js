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
const filenameInput = document.querySelector('#douyin-filename');
const dlMessage = document.querySelector('#douyin-dl-message');

const PROXIES = [
  (url) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
  (url) => `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(url)}`,
  (url) => `https://test.cors.workers.dev/?${url}`,
  (url) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
  (url) => `https://api.cors.lol/?url=${encodeURIComponent(url)}`,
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

async function tryTarget(target) {
  /* Fire every proxy for this target in parallel; the first parseable
     result wins. Public proxies come and go, so redundancy beats
     serial retries. */
  const results = await Promise.allSettled(
    PROXIES.map(async (proxy) => {
      const res = await fetchWithTimeout(proxy(target), 20000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const info = parseShareHtml(html);
      if (!info) throw new Error('unparsable html');
      return info;
    })
  );
  for (const result of results) {
    if (result.status === 'fulfilled') return result.value;
  }
  return null;
}

async function viaProxies({ url, id }) {
  const targets = [];
  if (id) targets.push(`https://www.iesdouyin.com/share/video/${id}/`);
  if (url) targets.push(url);
  if (!targets.length) return null;

  for (const target of targets) {
    const info = await tryTarget(target);
    if (info) return info;
  }

  /* Last resort: resolve the short link via microlink to discover the
     canonical share-page id, then fetch that page through the proxies. */
  if (url && !id) {
    const resolved = await resolveShortLink(url);
    if (resolved) {
      const info = await tryTarget(`https://www.iesdouyin.com/share/video/${resolved}/`);
      if (info) return info;
    }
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

function defaultFilename(info) {
  return (info.desc || (info.id ? `抖音视频 ${info.id}` : '') || 'douyin')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .trim()
    .slice(0, 100);
}

function safeFilename(name, fallback) {
  const cleaned = name
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return cleaned || fallback;
}

function render(info) {
  current = info;
  const list = (info.candidates && info.candidates.length)
    ? info.candidates
    : [info.playUrl, info.playWmUrl].filter(Boolean);
  current.candidates = list;
  current.candidateIndex = 0;
  const playUrl = list[0] || '';

  if (playUrl) {
    video.hidden = false;
    video.src = playUrl;
    if (info.cover) video.poster = info.cover;
  } else {
    video.hidden = true;
    video.removeAttribute('src');
  }

  titleEl.textContent = info.desc || `抖音视频 ${info.id}`;
  filenameInput.value = defaultFilename(info);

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

/* If one play URL fails (CDN 403, expired signature, timeout), cycle to
   the next candidate until one plays. */
video.addEventListener('error', () => {
  if (!current || !current.candidates) return;
  const next = (current.candidateIndex || 0) + 1;
  if (next < current.candidates.length) {
    current.candidateIndex = next;
    video.src = current.candidates[next];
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

/* Probe a (same-origin) download URL cheaply: one byte of range request. */
async function probeUrl(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Range: 'bytes=0-0' },
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function download() {
  if (!current) return;
  const list = (current.candidates && current.candidates.length)
    ? current.candidates
    : [current.playUrl || current.playWmUrl].filter(Boolean);
  if (!list.length) return;

  const fallback = defaultFilename(current);
  const base = safeFilename(filenameInput.value, fallback);
  filenameInput.value = base;
  const name = /\.mp4$/i.test(base) ? base : `${base}.mp4`;
  const encodedName = encodeURIComponent(name);

  downloadBtn.disabled = true;
  try {
    for (let i = 0; i < list.length; i++) {
      const source = list[i];
      dlMessage.textContent = i === 0 ? '准备下载…' : `切换线路 ${i + 1} 重试…`;
      /* Same-origin proxy => `download` attribute works, no new tab. */
      const proxy = `/api/douyin/video?u=${encodeURIComponent(source)}&name=${encodedName}`;
      if (await probeUrl(proxy)) {
        const link = document.createElement('a');
        link.href = proxy;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        dlMessage.textContent = '已开始保存';
        return;
      }
    }
    dlMessage.textContent = '下载失败，请重试。';
    dlMessage.classList.add('message--error');
  } finally {
    downloadBtn.disabled = false;
  }
}

parseBtn.addEventListener('click', parse);
filenameInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void download();
  }
});
clearBtn.addEventListener('click', () => {
  input.value = '';
  setMessage('');
  result.hidden = true;
  current = null;
  video.removeAttribute('src');
});
downloadBtn.addEventListener('click', download);
input.addEventListener('paste', () => setTimeout(parse, 60));
