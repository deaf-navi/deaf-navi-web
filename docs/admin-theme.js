// Loaded without defer: the saved theme must be on <html> before first paint.
// Without this script the admin stays in the simple theme with its menu open.
// Listeners are delegated, so report markup replaced after a retry keeps working.
(() => {
  const KEY = 'deafnavi-admin-theme';
  const MOTION_KEY = 'deafnavi-admin-motion';
  const THEMES = ['simple', 'vivid', 'steampunk'];
  const root = document.documentElement;
  let pageOnly = false;
  let motionPageOnly = false;

  // 'matsuri' is the former name of the vivid theme and may still be saved.
  const normalize = value => {
    const theme = value === 'matsuri' ? 'vivid' : value;
    return THEMES.includes(theme) ? theme : 'simple';
  };

  const saved = () => {
    try {
      return normalize(localStorage.getItem(KEY));
    } catch {
      // A restored page can already have a choice even when storage is blocked.
      return normalize(root.dataset.adminTheme);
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
      pageOnly = false;
    } catch {
      // A quota error can leave an older setting readable.
      pageOnly = true;
    }
  };

  // The decoration moves unless it was stopped here. CSS does the moving and the stopping.
  const savedPause = () => {
    try {
      return localStorage.getItem(MOTION_KEY) === 'paused';
    } catch {
      return root.dataset.adminMotion === 'paused';
    }
  };

  const applyPause = paused => {
    if (paused) root.dataset.adminMotion = 'paused'; else delete root.dataset.adminMotion;
    const label = paused ? '飾りの動きを再開' : '飾りの動きを一時停止';
    document.querySelectorAll('[data-motion-toggle]').forEach(button => {
      button.setAttribute('aria-label', label);
      button.setAttribute('title', label);
    });
  };

  const choosePause = paused => {
    applyPause(paused);
    try {
      localStorage.setItem(MOTION_KEY, paused ? 'paused' : 'running');
      motionPageOnly = false;
    } catch {
      motionPageOnly = true;
    }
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
  applyPause(savedPause());

  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.adminTheme);
    applyPause(root.dataset.adminMotion === 'paused');
    // On touch WebKit the backdrop needs a handler on its own element.
    document.querySelector('.admin-layout')?.addEventListener('click', event => {
      if (root.dataset.adminMenu === 'open' && event.target === event.currentTarget) setMenu(false);
    });
  });

  document.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    const choice = target.closest('[data-theme-choice]');
    if (choice) choose(normalize(choice.dataset.themeChoice));
    if (target.closest('[data-motion-toggle]')) choosePause(root.dataset.adminMotion !== 'paused');
    if (target.closest('.admin-menu-toggle')) setMenu(true);
    else if (target.closest('.admin-menu-close')) setMenu(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.dataset.adminMenu === 'open') setMenu(false);
  });

  // Restricted windows may lack matchMedia. The theme and menu still work there.
  window.matchMedia?.('(max-width: 860px)')?.addEventListener?.('change', () => setMenu(false, false));

  // Follow a change made in another admin tab, and reset the menu after Back.
  window.addEventListener('storage', event => {
    // The key is null when the whole storage was cleared.
    if (event.key === KEY || event.key === null) {
      pageOnly = false;
      apply(saved());
    }
    if (event.key === MOTION_KEY || event.key === null) {
      motionPageOnly = false;
      applyPause(savedPause());
    }
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (!pageOnly) apply(saved());
    if (!motionPageOnly) applyPause(savedPause());
    setMenu(false, false);
  });
})();
