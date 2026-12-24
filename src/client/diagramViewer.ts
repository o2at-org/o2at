/** Full-screen viewer for every .o2at-figure on the page, with pan and zoom. */
export function mountDiagramViewer() {
  if (document.documentElement.dataset.o2atViewerReady) return;
  document.documentElement.dataset.o2atViewerReady = 'true';

  let cloneCount = 0;
  let opener: HTMLElement | null = null;
  let previousOverflow = '';
  let previousScroll = 0;
  let isOpen = false;
  let canvas: SVGSVGElement | null = null;
  let candidates: SVGSVGElement[] = [];
  let shown: SVGSVGElement | null = null;
  let width = 1;
  let height = 1;
  let panX = 0;
  let panY = 0;
  let scale = 1;
  let fitScale = 1;
  const pointers = new Map<number, { x: number; y: number }>();

  const dialog = document.createElement('dialog');
  dialog.id = 'o2at-diagram-dialog';
  dialog.className = 'o2at-viewer';
  dialog.setAttribute('aria-labelledby', 'o2at-viewer-title');
  dialog.innerHTML = '<header class="o2at-viewer-header"><h2 id="o2at-viewer-title"></h2><button type="button" data-viewer-action="close" aria-label="Close diagram viewer">Close</button></header><div class="o2at-viewer-controls" aria-label="Diagram controls"><button type="button" data-viewer-action="in" aria-label="Zoom in">Zoom in</button><button type="button" data-viewer-action="out" aria-label="Zoom out">Zoom out</button><output class="o2at-zoom-readout" aria-label="Diagram zoom">100%</output><button type="button" data-viewer-action="fit">Fit to view</button><button type="button" data-viewer-action="reset">Reset</button></div><div class="o2at-viewer-stage" tabindex="0" role="group" aria-label="Diagram canvas. Arrow keys pan; plus and minus zoom; F fits the diagram."></div><footer class="o2at-viewer-footer"><p class="viewer-caption"></p><p>Drag to pan. Pinch or use the controls to zoom. Arrow keys pan; + / − zoom; F fits.</p><a class="o2at-viewer-download" download>Download SVG</a><a class="o2at-viewer-source" download hidden>Editable source</a></footer>';
  document.body.appendChild(dialog);
  const stage = dialog.querySelector<HTMLElement>('.o2at-viewer-stage')!;
  const readout = dialog.querySelector('output')!;

  /** Centre a diagram that fits; otherwise stop it being dragged out of sight. */
  function clampPan() {
    const stageWidth = stage.clientWidth;
    const stageHeight = stage.clientHeight;
    panX = width * scale <= stageWidth ? (stageWidth - width * scale) / 2 : Math.min(stageWidth * 0.7, Math.max(stageWidth * 0.3 - width * scale, panX));
    panY = height * scale <= stageHeight ? (stageHeight - height * scale) / 2 : Math.min(stageHeight * 0.7, Math.max(stageHeight * 0.3 - height * scale, panY));
  }
  function draw() {
    if (!canvas) return;
    clampPan();
    canvas.style.transform = `translate(${panX}px,${panY}px) scale(${scale})`;
    readout.textContent = `${Math.round(scale * 100)}%`;
  }
  function fit() {
    if (!canvas) return;
    fitScale = Math.min((stage.clientWidth - 28) / width, (stage.clientHeight - 28) / height);
    scale = Math.max(0.03, fitScale);
    panX = (stage.clientWidth - width * scale) / 2;
    panY = (stage.clientHeight - height * scale) / 2;
    draw();
  }
  function zoom(factor: number, x = stage.clientWidth / 2, y = stage.clientHeight / 2) {
    const before = scale;
    scale = Math.min(Math.max(4, fitScale * 12), Math.max(fitScale * 0.5, scale * factor));
    panX = x - (x - panX) * scale / before;
    panY = y - (y - panY) * scale / before;
    draw();
  }

  /** Copy a diagram with fresh IDs, so its references don't point at the original. */
  function cloneSvg(original: SVGSVGElement) {
    const copy = original.cloneNode(true) as SVGSVGElement;
    const prefix = `o2at-modal-${++cloneCount}-`;
    const ids = new Map<string, string>();
    copy.querySelectorAll('[id]').forEach(node => ids.set(node.id, prefix + node.id));
    if (copy.id) ids.set(copy.id, prefix + copy.id);
    [copy, ...copy.querySelectorAll('*')].forEach(node => {
      for (const attribute of [...node.attributes]) {
        let value = attribute.value;
        if (attribute.name === 'id') value = ids.get(value) || value;
        else if (attribute.name === 'aria-labelledby' || attribute.name === 'aria-describedby') value = value.split(/\s+/).map(id => ids.get(id) || id).join(' ');
        else {
          value = value.replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${ids.get(id) || id})`);
          if ((attribute.name === 'href' || attribute.name === 'xlink:href') && value.startsWith('#')) value = '#' + (ids.get(value.slice(1)) || value.slice(1));
        }
        node.setAttribute(attribute.name, value);
      }
      if (node.tagName.toLowerCase() === 'style') {
        let css = node.textContent || '';
        for (const [from, to] of ids) css = css.split('#' + from).join('#' + to);
        node.textContent = css;
      }
    });
    return copy;
  }

  function restorePage() {
    if (!isOpen) return;
    isOpen = false;
    pointers.clear();
    document.body.style.overflow = previousOverflow;
    stage.replaceChildren();
    canvas = null;
    shown = null;
    candidates = [];
    window.scrollTo({ top: previousScroll, behavior: 'instant' });
    opener?.focus({ preventScroll: true });
  }
  function close() {
    if (dialog.open) dialog.close();
    restorePage();
  }

  /** Show the wide or narrow drawing, whichever appears larger in this window. */
  function choose() {
    const availableWidth = Math.max(1, stage.clientWidth - 28);
    const availableHeight = Math.max(1, stage.clientHeight - 28);
    const scaleFor = (svg: SVGSVGElement) => {
      const box = svg.viewBox.baseVal;
      return Math.min(availableWidth / box.width, availableHeight / box.height);
    };
    const best = candidates.reduce<SVGSVGElement | null>((winner, svg) => (winner && scaleFor(winner) >= scaleFor(svg) ? winner : svg), null);
    if (!best) return;
    if (best !== shown) {
      shown = best;
      canvas = cloneSvg(best);
      const box = best.viewBox.baseVal;
      width = box.width;
      height = box.height;
      canvas.classList.add('o2at-viewer-svg');
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      stage.replaceChildren(canvas);
      dialog.querySelector<HTMLAnchorElement>('.o2at-viewer-download')!.href = best.parentElement!.dataset.export!;
    }
    fit();
  }
  function open(figure: Element, button: HTMLElement) {
    if (dialog.open) return;
    if (isOpen) restorePage();
    candidates = [...figure.querySelectorAll<SVGSVGElement>('.o2at-diagram-stage svg')];
    if (!candidates.length) return;
    opener = button;
    previousOverflow = document.body.style.overflow;
    previousScroll = window.scrollY;
    dialog.querySelector('h2')!.textContent = figure.querySelector('h3')?.textContent || 'Engineering diagram';
    dialog.querySelector('.viewer-caption')!.textContent = figure.querySelector('.o2at-diagram-caption')?.textContent || '';
    const source = figure.querySelector<HTMLAnchorElement>('.o2at-diagram-links a:nth-child(2)');
    const sourceLink = dialog.querySelector<HTMLAnchorElement>('.o2at-viewer-source')!;
    sourceLink.hidden = !source;
    if (source) {
      sourceLink.href = source.href;
      sourceLink.textContent = ' · Editable source';
    } else sourceLink.removeAttribute('href');
    isOpen = true;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    choose();
    dialog.querySelector<HTMLElement>('[data-viewer-action="close"]')!.focus();
  }

  document.querySelectorAll('.o2at-figure').forEach(figure => {
    const button = figure.querySelector<HTMLElement>('.o2at-expand')!;
    button.hidden = false;
    button.addEventListener('click', () => open(figure, button));
    figure.querySelector('.o2at-diagram-stage')!.addEventListener('click', () => {
      if (!window.getSelection()?.toString()) open(figure, button);
    });
  });
  dialog.addEventListener('click', event => {
    const action = (event.target as Element).closest<HTMLElement>('[data-viewer-action]')?.dataset.viewerAction;
    if (action === 'close') close();
    else if (action === 'in') zoom(1.3);
    else if (action === 'out') zoom(1 / 1.3);
    else if (action === 'fit' || action === 'reset') fit();
  });
  dialog.addEventListener('close', () => { if (!dialog.open) restorePage(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll<HTMLElement>('button,[href],.o2at-viewer-stage')].filter(node => !node.hidden);
      const first = focusable[0];
      const last = focusable.at(-1)!;
      if (event.shiftKey && target === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && target === last) { event.preventDefault(); first.focus(); }
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'f', 'F', '0'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '+' || event.key === '=') zoom(1.3);
      else if (event.key === '-') zoom(1 / 1.3);
      else if (['f', 'F', '0'].includes(event.key)) fit();
      else {
        panX += event.key === 'ArrowLeft' ? 48 : event.key === 'ArrowRight' ? -48 : 0;
        panY += event.key === 'ArrowUp' ? 48 : event.key === 'ArrowDown' ? -48 : 0;
        draw();
      }
    }
  });
  stage.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const box = stage.getBoundingClientRect();
    zoom(Math.exp(-event.deltaY * 0.002), event.clientX - box.left, event.clientY - box.top);
  }, { passive: false });
  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  stage.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const before = [...pointers.values()];
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = [...pointers.values()];
    if (before.length === 2 && after.length === 2) {
      const a = before[0];
      const b = before[1];
      const c = after[0];
      const d = after[1];
      const oldDistance = Math.hypot(a.x - b.x, a.y - b.y);
      const newDistance = Math.hypot(c.x - d.x, c.y - d.y);
      const box = stage.getBoundingClientRect();
      if (oldDistance > 0) zoom(newDistance / oldDistance, (c.x + d.x) / 2 - box.left, (c.y + d.y) / 2 - box.top);
      panX += (c.x + d.x - a.x - b.x) / 2;
      panY += (c.y + d.y - a.y - b.y) / 2;
    } else {
      panX += event.clientX - previous.x;
      panY += event.clientY - previous.y;
    }
    draw();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(type, event => pointers.delete(event.pointerId));
  new ResizeObserver(() => { if (dialog.open) choose(); }).observe(stage);
}
