(function () {
  var theme = 'dark';
  try {
    var saved = localStorage.getItem('wishbook:theme') || 'system';
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    theme = saved === 'dark' || (saved === 'system' && prefersDark) ? 'dark' : 'light';
  } catch (e) {}
  document.documentElement.dataset.theme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#090b13' : '#f3f5fb');
})();
