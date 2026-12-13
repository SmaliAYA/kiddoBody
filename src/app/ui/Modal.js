import { h, icon } from './dom.js';

/**
 * Accessible dialogs: Esc / backdrop click / close button, focus is moved inside and restored afterwards.
 * Used for How to Play, Stations overview, Settings and every confirmation.
 */
export class ModalManager {
  constructor(root, audio) {
    this.root = root;
    this.audio = audio;
    this.stack = [];
    this._onKey = (e) => {
      const top = this.stack[this.stack.length - 1];
      if (!top) return;
      if (e.key === 'Escape' && top.dismissible) { e.preventDefault(); top.close(); }
      if (e.key === 'Tab') this._trapFocus(e, top);
    };
    document.addEventListener('keydown', this._onKey);
  }

  get isOpen() { return this.stack.length > 0; }

  open({ title, body, actions = [], wide = false, dismissible = true, onClose, className = '' }) {
    const previousFocus = document.activeElement;
    const titleId = `modal-title-${Math.random().toString(36).slice(2, 8)}`;

    const closeBtn = dismissible
      ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fermer', onClick: () => handle.close() }, icon('close'))
      : null;
    const footer = actions.length
      ? h('footer', { class: 'modal-footer' }, actions.map((a) => h('button', {
        class: `btn ${a.variant ? `btn-${a.variant}` : ''}`.trim(), type: 'button', 'data-sound': a.sound,
        onClick: () => { a.onClick?.(handle); if (a.close !== false) handle.close(a.result); },
      }, a.icon ? icon(a.icon) : null, a.label)))
      : null;

    const dialog = h('div', { class: `modal ${wide ? 'modal-wide' : ''} ${className}`.trim(), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
      h('header', { class: 'modal-header' }, h('h2', { id: titleId }, title), closeBtn),
      h('div', { class: 'modal-body' }, body),
      footer);
    const backdrop = h('div', { class: 'modal-backdrop' }, dialog);
    if (dismissible) backdrop.addEventListener('pointerdown', (e) => { if (e.target === backdrop) handle.close(); });

    let closed = false;
    const handle = {
      el: dialog,
      dismissible,
      close: (result) => {
        if (closed) return;
        closed = true;
        this.stack = this.stack.filter((m) => m !== handle);
        backdrop.classList.remove('is-open');
        setTimeout(() => backdrop.remove(), 220);
        if (previousFocus && previousFocus.focus) previousFocus.focus({ preventScroll: true });
        onClose?.(result);
        handle.resolve?.(result);
      },
    };

    this.root.append(backdrop);
    this.stack.push(handle);
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      const first = dialog.querySelector('[data-autofocus]') ?? dialog.querySelector('.modal-footer .btn') ?? dialog.querySelector('button, input, [href]') ?? dialog;
      first.focus({ preventScroll: true });
    });
    return handle;
  }

  /** Resolves with true (confirmed) or false (cancelled / dismissed). */
  confirm({ title, message, confirmLabel = 'Confirmer', cancelLabel = 'Annuler', danger = false }) {
    return new Promise((resolve) => {
      const handle = this.open({
        title,
        body: h('p', { class: 'modal-text' }, message),
        actions: [
          { label: cancelLabel, variant: 'ghost', result: false, sound: 'back' },
          { label: confirmLabel, variant: danger ? 'danger' : '', result: true },
        ],
        onClose: (result) => resolve(result === true),
      });
      handle.resolve = null;
    });
  }

  _trapFocus(e, top) {
    const focusable = [...top.el.querySelectorAll('button:not([disabled]), input, [href], [tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) { e.preventDefault(); return; }
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  closeAll() { [...this.stack].reverse().forEach((m) => m.close()); }

  dispose() {
    document.removeEventListener('keydown', this._onKey);
    this.closeAll();
  }
}
