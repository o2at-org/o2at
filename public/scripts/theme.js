(() => {
  const key = 'o2at-theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const isTheme = value => value === 'light' || value === 'dark';
  const selected = () => root.dataset.theme || (system.matches ? 'dark' : 'light');

  try {
    const saved = localStorage.getItem(key);
    if (isTheme(saved)) root.dataset.theme = saved;
  } catch {
    // Browser storage can be unavailable. The toggle can still work for this page.
  }

  const bars = [...document.querySelectorAll('meta[name="theme-color"]')];
  const defaults = bars.map(bar => bar.content);
  const applyBarColour = () => {
    bars.forEach((bar, index) => {
      bar.content = root.dataset.theme
        ? (selected() === 'dark' ? '#0B0E14' : '#F5F7F7')
        : defaults[index];
    });
  };
  applyBarColour();

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('#theme-toggle');
    if (!button) return;
    const updateButton = () => {
      const nextTheme = selected() === 'dark' ? 'light' : 'dark';
      button.querySelector('.theme-toggle-label').textContent = `${nextTheme === 'dark' ? 'Dark' : 'Light'} mode`;
      button.title = `Switch to ${nextTheme} mode`;
      applyBarColour();
    };
    updateButton();
    button.hidden = false;
    button.addEventListener('click', () => {
      root.dataset.theme = selected() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* page preference still applies */ }
      updateButton();
    });
    system.addEventListener('change', updateButton);
    window.addEventListener('storage', event => {
      if (event.key !== key && event.key !== null) return;
      if (isTheme(event.newValue)) root.dataset.theme = event.newValue;
      else delete root.dataset.theme;
      updateButton();
    });
  }, { once: true });
})();
