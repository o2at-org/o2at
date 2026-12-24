document.addEventListener('error', (event) => {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const fallback = image.dataset.fallback;
  if (!fallback || image.dataset.fallbackApplied) return;
  image.dataset.fallbackApplied = 'true';
  image.src = fallback;
}, true);
