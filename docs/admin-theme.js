// Loaded without defer: the saved theme must be on <html> before first paint.
// Without this script the admin stays in the simple theme with its menu open.
// Listeners are delegated, so report markup replaced after a retry keeps working.
(() => {
  const KEY = 'deafnavi-admin-theme';
  const THEMES = ['simple', 'vivid', 'steampunk'];
  const root = document.documentElement;
  let pageOnly = false;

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
    if (choice) choose(normalize(choice.dataset.themeChoice));
    if (target.closest('.admin-menu-toggle')) setMenu(true);
    else if (target.closest('.admin-menu-close')) setMenu(false);
    // The dimmed area is a pseudo-element of the layout, so it reports the layout itself.
    else if (root.dataset.adminMenu === 'open' && target.matches('.admin-layout')) setMenu(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && root.dataset.adminMenu === 'open') setMenu(false);
  });

  // Restricted windows may lack matchMedia. The theme and menu still work there.
  window.matchMedia?.('(max-width: 860px)')?.addEventListener?.('change', () => setMenu(false, false));

  // Follow a change made in another admin tab, and reset the menu after Back.
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    pageOnly = false;
    apply(saved());
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    if (!pageOnly) apply(saved());
    setMenu(false, false);
  });
})();
