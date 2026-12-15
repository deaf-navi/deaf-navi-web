// Local artwork keeps the emergency guide usable without external icon fonts.
const paths = {
  emergency: 'M5 17v-5a7 7 0 0 1 14 0v5M4 17h16v4H4zM12 1v1M3 4l2 2m16-2-2 2m-10 6q0-3 3-3',
  medical: 'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM9 13h6m-3-3v6',
  education: 'm1 9 11-5 11 5-11 5L1 9Zm5 3v5q6 4 12 0v-5m4-2v7',
  employment: 'M8 7V4h8v3M4 7h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Zm-2 4q10 5 20 0m-10 2v3',
  phone: 'M8 3H5q-2 0-2 2c0 9 7 16 16 16q2 0 2-2v-3l-5-2-2 2q-4-2-6-6l2-2-2-5Zm6 0q7 1 7 7m-7-3q3 0 3 3',
  life: 'm2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  close: 'm6 6 12 12M6 18 18 6',
  next: 'm9 5 7 7-7 7',
  top: 'm5 12 7-7 7 7m-7-7v15',
  all: 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
  speech: 'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4q-2 0-2-2V7q0-3 3-3Zm2 5h10M7 13h7',
  stay: 'M3 19V6m0 9h18v4m-17-4v-4h14q3 0 3 3v1M7 11V8h5v3',
  disaster: 'm12 2 8 3v6q0 7-8 11-8-4-8-11V5l8-3Zm-4 10 3 3 5-6',
};

export function guideIcon(name) {
  return `<svg class="guide-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

export const guideIllustration = `<img class="guide-illustration" src="./scene-guide.svg" width="300" height="156" alt="">`;
