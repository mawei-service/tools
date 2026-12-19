import { iconSvg } from './nav.js';

const tools = [
  {
    title: 'JSON 格式化',
    description: '格式化、压缩和校验 JSON 数据。',
    icon: 'braces',
    tint: 'tint-blue',
    href: '/tools/json/',
  },
  {
    title: 'Unix 时间戳',
    description: '查看和转换秒级、毫秒级时间戳。',
    icon: 'clock',
    tint: 'tint-orange',
    href: '/tools/timestamp/',
  },
  {
    title: 'Base64 编解码',
    description: '文本与文件的 Base64 互转，支持上传与下载。',
    icon: 'code',
    tint: 'tint-green',
    href: '/tools/base64/',
  },
  {
    title: 'URL 编解码',
    description: 'URL 在线编码与解码，支持组件 / 整串模式和多次转换。',
    icon: 'link',
    tint: 'tint-blue',
    href: '/tools/url/',
  },
  {
    title: 'XML 格式化',
    description: '格式化、校验和压缩 XML 文档。',
    icon: 'xml',
    tint: 'tint-teal',
    href: '/tools/xml/',
  },
  {
    title: '随机字符串',
    description: '生成指定长度的随机字符串，可配置字符类型。',
    icon: 'shuffle',
    tint: 'tint-indigo',
    href: '/tools/random/',
  },
  {
    title: '文本对比',
    description: '按行对比两段文本，标色显示差异。',
    icon: 'columns',
    tint: 'tint-cyan',
    href: '/tools/diff/',
  },
  {
    title: 'Cron 表达式',
    description: '校验并解读 Cron 表达式，计算未来执行时间。',
    icon: 'calendar',
    tint: 'tint-purple',
    href: '/tools/cron/',
  },
  {
    title: '代码美化',
    description: '格式化 JSON、JS/TS、CSS、HTML、XML、SQL 与 YAML。',
    icon: 'format',
    tint: 'tint-purple',
    href: '/tools/format/',
  },
  {
    title: '文本分析',
    description: '统计字符、行数与词频，去重、排序和整理文本。',
    icon: 'text',
    tint: 'tint-green',
    href: '/tools/text/',
  },
  {
    title: '二维码工具',
    description: '生成带 Logo 的二维码，或上传图片解析内容。',
    icon: 'qrcode',
    tint: 'tint-blue',
    href: '/tools/qr/',
  },
  {
    title: 'Markdown 预览',
    description: '实时渲染 Markdown，并导出为 HTML 文件。',
    icon: 'markdown',
    tint: 'tint-cyan',
    href: '/tools/markdown/',
  },
  {
    title: '计算器与单位换算',
    description: '基础计算、长度、重量、温度、字节与常用汇率换算。',
    icon: 'calculator',
    tint: 'tint-orange',
    href: '/tools/calc/',
  },
  {
    title: '抖音视频下载',
    description: '粘贴抖音分享链接，解析并下载视频。',
    icon: 'video',
    tint: 'tint-pink',
    href: '/tools/douyin/',
  },
  {
    title: '国密算法',
    description: 'SM2 加解密 / 签名验签、SM3 哈希、SM4 对称加解密。',
    icon: 'lock',
    tint: 'tint-red',
    href: '/tools/gm/',
  },
  {
    title: 'IP 与 DNS 查询',
    description: '查询当前访问者的出口 IP、地理位置及 DNS 解析记录。',
    icon: 'globe',
    tint: 'tint-teal',
    href: '/tools/ip/',
  },
];

const grid = document.querySelector('#tool-grid');
const template = document.querySelector('#tool-row-template');
const search = document.querySelector('#tool-search');
const emptyState = document.querySelector('#empty-state');

/* ---------- pinned (收藏/置顶) tools ---------- */
const PIN_KEY = 'tools:pinned';

function loadPinned() {
  try {
    const raw = JSON.parse(localStorage.getItem(PIN_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

const pinned = loadPinned();

function savePinned() {
  try {
    localStorage.setItem(PIN_KEY, JSON.stringify([...pinned]));
  } catch { /* private mode etc. */ }
}

function togglePin(href) {
  if (pinned.has(href)) pinned.delete(href);
  else pinned.add(href);
  savePinned();
  renderTools(search.value);
}

function renderTools(query = '') {
  const keyword = query.trim().toLowerCase();
  const matched = tools.filter((tool) =>
    !keyword ||
    tool.title.toLowerCase().includes(keyword) ||
    tool.description.toLowerCase().includes(keyword)
  );
  // Pinned tools first; stable sort keeps the original order inside groups.
  matched.sort((a, b) => (pinned.has(b.href) ? 1 : 0) - (pinned.has(a.href) ? 1 : 0));

  grid.replaceChildren();

  for (const tool of matched) {
    const node = template.content.cloneNode(true);
    const row = node.querySelector('.tool-row');
    const link = row.querySelector('.row-main');
    link.href = tool.href;
    const tile = node.querySelector('.icon-tile');
    tile.classList.add(tool.tint);
    tile.innerHTML = iconSvg(tool.icon);
    node.querySelector('.row-title').textContent = tool.title;
    node.querySelector('.row-desc').textContent = tool.description;

    const pinBtn = row.querySelector('.pin-btn');
    const isPinned = pinned.has(tool.href);
    pinBtn.setAttribute('aria-pressed', String(isPinned));
    pinBtn.setAttribute('aria-label', isPinned ? `取消置顶：${tool.title}` : `置顶：${tool.title}`);
    pinBtn.classList.toggle('pin-btn--on', isPinned);
    pinBtn.innerHTML = iconSvg('pin');
    pinBtn.addEventListener('click', (event) => {
      event.preventDefault();
      togglePin(tool.href);
    });

    grid.append(node);
  }

  emptyState.hidden = matched.length > 0;
}

search.addEventListener('input', (event) => renderTools(event.target.value));
renderTools();
