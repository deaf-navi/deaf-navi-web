// Loaded without defer: the saved theme must be on <html> before first paint.
// Without this script the admin stays in the simple theme with its menu open.
// Listeners are delegated, so report markup replaced after a retry keeps working.
(() => {
  const KEY = 'deafnavi-admin-theme';
  const THEMES = ['simple', 'matsuri'];
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 860px)');
  // Only controls that change the view celebrate. Logout and record forms stay plain.
  const JOYFUL = '.admin-theme button, .admin-sidebar nav a, .admin-next a, .admin-metrics a,'
    + ' .admin-access-summary a, .aa-tabs a, .aa-filters button, .aa-filters a, .aa-presets a, .aa-chart-grid a';

  const saved = () => {
    try {
      const value = localStorage.getItem(KEY);
      return THEMES.includes(value) ? value : THEMES[0];
    } catch {
      return THEMES[0];
    }
  };

  const apply = theme => {
    root.dataset.adminTheme = theme;
    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    });
  };

  const choose = theme => {
    apply(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Storage may be blocked. The choice still applies to this page.
    }
  };

  // One short burst of paper confetti at the control that was used.
  const burst = (x, y) => {
    if (calm.matches || !document.body.animate) return;
    const layer = document.createElement('div');
    layer.className = 'admin-burst';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.left = x + 'px';
    layer.style.top = y + 'px';
    const pieces = Array.from({ length: 16 }, (_, index) => {
      const piece = document.createElement('i');
      const angle = (index / 16) * Math.PI * 2;
      const reach = 46 + (index % 4) * 18;
      const dx = Math.cos(angle) * reach;
      const dy = Math.sin(angle) * reach - 24;
      layer.append(piece);
      return [piece, dx, dy, (index % 2 ? 1 : -1) * (90 + index * 14)];
    });
    document.body.append(layer);
    const runs = pieces.map(([piece, dx, dy, turn]) => piece.animate([
      { transform: 'translate(0, 0) scale(.3)', opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(1)`, opacity: 1, offset: .55 },
      { transform: `translate(${dx * 1.15}px, ${dy + 52}px) rotate(${turn * 1.6}deg) scale(.7)`, opacity: 0 }
    ], { duration: 760, easing: 'cubic-bezier(.2, .75, .35, 1)', fill: 'forwards' }).finished);
    Promise.allSettled(runs).then(() => layer.remove());
  };

  // Applause in sign language: the hands beside the heading wave once.
  let applause;
  const cheer = () => {
    if (calm.matches) return;
    clearTimeout(applause);
    root.dataset.adminCheer = '';
    applause = setTimeout(() => { delete root.dataset.adminCheer; }, 1500);
  };

  const setMenu = (open, moveFocus = true) => {
    const toggle = document.querySelector('.admin-menu-toggle');
    const workspace = document.querySelector('.admin-workspace');
    if (!toggle || !workspace) return;
    const wasOpen = root.dataset.adminMenu === 'open';
    if (open) root.dataset.adminMenu = 'open'; else delete root.dataset.adminMenu;
    workspace.inert = open;
    toggle.setAttribute('aria-expanded', String(open));
    if (!moveFocus) return;
    if (open) document.querySelector('.admin-menu-close')?.focus();
    else if (wasOpen) toggle.focus();
  };

  apply(saved());

  document.addEventListener('DOMContentLoaded', () => apply(root.dataset.adminTheme));

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const choice = target.closest('[data-theme-choice]');
    if (choice) {
      const changed = root.dataset.adminTheme !== choice.dataset.themeChoice;
      choose(choice.dataset.themeChoice);
      if (changed && root.dataset.adminTheme === 'matsuri') cheer();
    }
    if (target.closest('.admin-menu-toggle')) setMenu(true);
    else if (target.closest('.admin-menu-close')) setMenu(false);
    // The dimmed area is a pseudo-element of the layout, so it reports the layout itself.
    else if (root.dataset.adminMenu === 'open' && target.matches('.admin-layout')) setMenu(false);

    const joyful = root.dataset.adminTheme === 'matsuri' && target.closest(JOYFUL);
    if (joyful) {
      const box = joyful.getBoundingClientRect();
      const pointer = event.detail > 0;
      burst(pointer ? event.clientX : box.left + box.width / 2, pointer ? event.clientY : box.top + box.height / 2);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.dataset.adminMenu === 'open') setMenu(false);
  });

  narrow.addEventListener('change', () => setMenu(false, false));

  // Follow a change made in another admin tab, and reset the menu after Back.
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) apply(saved());
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    apply(saved());
    setMenu(false, false);
    document.querySelectorAll('.admin-burst').forEach(layer => layer.remove());
  });
})();
