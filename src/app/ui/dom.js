/** Tiny hyperscript helper: h('button', { class: 'btn', onClick: fn }, 'Label', icon('play')) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'html') el.innerHTML = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

const PATHS = {
  soundOn: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z"/><path d="M16.2 9.2a4 4 0 010 5.6"/><path d="M18.8 6.6a7.7 7.7 0 010 10.8"/>',
  soundOff: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  play: '<path class="solid" d="M7.5 4.5l12 7.5-12 7.5z"/>',
  star: '<path class="solid" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.5 1.2 6.4L12 17.2l-5.7 3.2 1.2-6.4-4.7-4.5 6.4-.8z"/>',
  lock: '<rect x="5.5" y="11" width="13" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 017 0v3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  book: '<path d="M4 5.5h6.5A1.5 1.5 0 0112 7v12a1.5 1.5 0 00-1.5-1.5H4z"/><path d="M20 5.5h-6.5A1.5 1.5 0 0012 7v12a1.5 1.5 0 011.5-1.5H20z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 5h11l-2.5 4L17 13H6"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l8-8"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
  restart: '<path d="M4 12a8 8 0 112.6 5.9"/><path d="M4 18v-6h6"/>',
};

export function icon(name, extraClass = '') {
  const span = document.createElement('span');
  span.className = `icon ${extraClass}`.trim();
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" focusable="false">${PATHS[name] ?? ''}</svg>`;
  return span;
}

export const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Petite marque SVG : un cœur souriant avec une étoile. */
export function logoMark() {
  const span = document.createElement('span');
  span.className = 'logo-mark';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `
    <svg viewBox="0 0 64 64" focusable="false">
      <path d="M32 56C10 40 6 26 12 17c5-7 15-7 20 0 5-7 15-7 20 0 6 9 2 23-20 39z" fill="#ff6f91" stroke="#12363f" stroke-width="3" stroke-linejoin="round"/>
      <path d="M17 22c1-4 5-6 9-5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      <circle cx="25" cy="31" r="2.6" fill="#12363f"/><circle cx="39" cy="31" r="2.6" fill="#12363f"/>
      <path d="M26 38c3 4 9 4 12 0" fill="none" stroke="#12363f" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="21" cy="37" r="2.6" fill="#ffb3c4"/><circle cx="43" cy="37" r="2.6" fill="#ffb3c4"/>
      <path d="M50 6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#ffc94a" stroke="#12363f" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  return span;
}
