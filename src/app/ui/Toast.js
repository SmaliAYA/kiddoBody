import { h, icon } from './dom.js';

/** Short notifications (unlocks, achievements). Announced to screen readers through aria-live. */
export class ToastManager {
  constructor(root) {
    this.el = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    root.append(this.el);
  }

  show(title, message = '', { iconName = 'star', duration = 4200, tone = 'sun' } = {}) {
    const toast = h('div', { class: `toast toast-${tone}` },
      h('span', { class: 'toast-icon' }, icon(iconName)),
      h('div', { class: 'toast-text' }, h('strong', {}, title), message ? h('span', {}, message) : null));
    this.el.append(toast);
    requestAnimationFrame(() => toast.classList.add('is-in'));
    const remove = () => {
      toast.classList.remove('is-in');
      setTimeout(() => toast.remove(), 260);
    };
    const timer = setTimeout(remove, duration);
    toast.addEventListener('click', () => { clearTimeout(timer); remove(); });
    return toast;
  }
}
