const toggle = document.querySelector('#theme-toggle');

function savedTheme() {
  const value = localStorage.getItem('tools-theme');
  if (value === 'light' || value === 'dark') return value;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('tools-theme', theme);
  toggle?.setAttribute('aria-pressed', String(theme === 'dark'));
}

applyTheme(savedTheme());

toggle?.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});
