/*
 * Shared navigation for the Tools site.
 * Renders the sidebar (>= 900 px) and the bottom tab bar (narrow layouts).
 * Icons are inline SVG in the Feather/Lucide style (stroke 1.75, no external files).
 */

const PATHS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  braces: '<path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1"/><path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  xml: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="m9.5 12.5-2 2 2 2"/><path d="m14.5 12.5 2 2-2 2"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  columns: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9A2 2 0 0 1 15 10.8V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  chevron: '<polyline points="9 18 15 12 9 6"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  format: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/>',
  qrcode: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z"/>',
  markdown: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15V9l3 3 3-3v6"/><path d="M17 9v6"/><path d="m15 13 2 2 2-2"/>',
  calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11"/><line x1="12" y1="11" x2="12" y2="11"/><line x1="16" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="8" y2="15"/><line x1="12" y1="15" x2="12" y2="15"/><line x1="16" y1="15" x2="16" y2="18"/><line x1="8" y1="19" x2="8" y2="19"/><line x1="12" y1="19" x2="12" y2="19"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10.5 15.3 15.3 0 0 1-4 10.5 15.3 15.3 0 0 1-4-10.5A15.3 15.3 0 0 1 12 2z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
};

/* ---------- 月之暗面 / 月之明面 ---------- */
const THEME_KEY = 'theme';
const THEME_META_LIGHT = '#f2f2f7';
const THEME_META_DARK = '#000000';

function storedTheme() {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch (error) {
    return null;
  }
}

export function currentTheme() {
  const pinned = document.documentElement.dataset.theme;
  if (pinned === 'light' || pinned === 'dark') return pinned;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function syncThemeColor(theme) {
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta, index) => {
    if (index === 0) {
      meta.removeAttribute('media');
      meta.setAttribute('content', theme === 'dark' ? THEME_META_DARK : THEME_META_LIGHT);
    } else {
      meta.remove();
    }
  });
}

function syncThemeButtons(theme) {
  const dark = theme === 'dark';
  document.querySelectorAll('.theme-toggle').forEach((button) => {
    button.dataset.themeState = theme;
    button.setAttribute('aria-pressed', String(dark));
    button.setAttribute('aria-label', dark ? '切换到月之明面' : '切换到月之暗面');
    button.title = dark ? '切换到月之明面' : '切换到月之暗面';
    button.innerHTML = `${iconSvg('sun', 'theme-icon theme-icon--sun')}${iconSvg('moon', 'theme-icon theme-icon--moon')}`;
  });
}

export function applyTheme(theme, { persist = true } = {}) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') {
    root.dataset.theme = theme;
  } else {
    delete root.dataset.theme;
  }
  if (persist) {
    try {
      if (theme === 'light' || theme === 'dark') localStorage.setItem(THEME_KEY, theme);
      else localStorage.removeItem(THEME_KEY);
    } catch (error) {
      /* private mode: keep the session-only theme */
    }
  }
  syncThemeColor(theme || currentTheme());
  syncThemeButtons(theme || currentTheme());
}

function mountThemeToggles() {
  document.querySelectorAll('.toolbar').forEach((toolbar) => {
    if (toolbar.querySelector('.theme-toggle')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-toggle';
    button.addEventListener('click', () => {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
    toolbar.append(button);
  });
  syncThemeButtons(currentTheme());
}

export const NAV = [
  { id: 'home', label: '首页', href: '/', icon: 'home' },
  { id: 'json', label: 'JSON', href: '/tools/json/', icon: 'braces' },
  { id: 'xml', label: 'XML', href: '/tools/xml/', icon: 'xml' },
  { id: 'base64', label: 'Base64', href: '/tools/base64/', icon: 'code' },
  { id: 'url', label: 'URL', href: '/tools/url/', icon: 'link' },
  { id: 'timestamp', label: '时间戳', href: '/tools/timestamp/', icon: 'clock' },
  { id: 'cron', label: 'Cron', href: '/tools/cron/', icon: 'calendar' },
  { id: 'random', label: '随机串', href: '/tools/random/', icon: 'shuffle' },
  { id: 'douyin', label: '抖音', href: '/tools/douyin/', icon: 'video' },
  { id: 'diff', label: '对比', href: '/tools/diff/', icon: 'columns' },
  { id: 'gm', label: '国密', href: '/tools/gm/', icon: 'lock' },
  { id: 'format', label: '美化', href: '/tools/format/', icon: 'format' },
  { id: 'text', label: '文本', href: '/tools/text/', icon: 'text' },
  { id: 'qr', label: '二维码', href: '/tools/qr/', icon: 'qrcode' },
  { id: 'markdown', label: 'MD', href: '/tools/markdown/', icon: 'markdown' },
  { id: 'calc', label: '计算', href: '/tools/calc/', icon: 'calculator' },
  { id: 'ip', label: 'IP/DNS', href: '/tools/ip/', icon: 'globe' },
];

export function iconSvg(name, extraClass = '') {
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;
}

function isActive(item) {
  const page = document.body.dataset.page;
  if (item.id === 'home') return page === 'home';
  return page === item.id;
}

function renderSidebar() {
  const root = document.querySelector('#site-sidebar');
  if (!root) return;
  const items = NAV.map((item) => `
    <a class="sidebar-item" href="${item.href}" aria-label="${item.label}"${isActive(item) ? ' aria-current="page"' : ''}>
      ${iconSvg(item.icon)}<span>${item.label}</span>
    </a>`).join('');
  root.innerHTML = `
    <a class="brand" href="/" aria-label="Tools 首页">
      <span class="brand-mark" aria-hidden="true">T</span>
      <span class="brand-name"><strong>Tools</strong><small>纯前端工具合集</small></span>
    </a>
    <div class="list-section-header" id="sidebar-nav-label">工具</div>
    <nav aria-labelledby="sidebar-nav-label">${items}</nav>
    <div class="sidebar-footer">纯静态站点<br>无后端 · 无追踪</div>`;
}

function renderTabbar() {
  const root = document.querySelector('#site-tabbar');
  if (!root) return;
  root.innerHTML = NAV.map((item) => `
    <a class="tab" href="${item.href}" aria-label="${item.label}"${isActive(item) ? ' aria-current="page"' : ''}>
      ${iconSvg(item.icon)}<span>${item.label}</span>
    </a>`).join('');
}

/* 应用已保存的主题（细小的 head 内联脚本已提前做过一次，避免闪烁） */
applyTheme(storedTheme(), { persist: false });
mountThemeToggles();

if (typeof window.matchMedia === 'function') {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (storedTheme()) return;
    syncThemeColor(currentTheme());
    syncThemeButtons(currentTheme());
  };
  if (media.addEventListener) media.addEventListener('change', onChange);
  else if (media.addListener) media.addListener(onChange);
}

renderSidebar();
renderTabbar();
