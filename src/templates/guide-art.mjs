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

export const guideIllustration = `<svg class="guide-illustration" viewBox="0 0 310 158" fill="none" stroke="#194751" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.5" aria-hidden="true">
  <path fill="#b6e6d9" stroke="none" d="M27 135Q1 112 30 91q11-8 29-7c-2-32 17-53 48-48C139-5 192 1 210 43q51-10 53 44c34-1 40 35 10 48Z"/>
  <circle cx="211" cy="38" r="22" fill="#ffcd61" stroke="none"/>
  <path d="m211 6 1-4m25 12 5-6m-1 25 10-2m-65-19-4-6" stroke="#da882f" stroke-width="4"/>
  <path fill="#fffdf7" d="M188 105V69l31-25 31 25v45Z"/>
  <path d="m180 74 39-34 39 34" stroke="#194751" stroke-width="13"/>
  <path d="m180 74 39-34 39 34" stroke="#ff9769" stroke-width="6"/>
  <path d="M219 103V79h14v27" fill="#7dc7bb"/>
  <path d="M69 15h62q13 0 13 13v18q0 13-13 13h-11l-17 14 1-14H69q-13 0-13-13V28q0-13 13-13Z" fill="#fffefa"/>
  <g fill="#15786f" stroke="none"><circle cx="81" cy="37" r="5"/><circle cx="100" cy="37" r="5"/><circle cx="119" cy="37" r="5"/></g>
  <path d="m38 39 5 12 12 5-12 5-5 12-5-12-12-5 12-5Z" fill="#ffcd61" stroke-width="2.5"/>
  <path d="M53 96Q92 88 142 106q37-24 88-18l12 48q-43-4-95 13h-13q-48-10-94-4Z" fill="#46ab9b"/>
  <path d="M143 142q-38-16-88-6l12-56q45-5 76 15 33-26 75-20l10 52q-52-3-85 15Z" fill="#fffdf7"/>
  <path d="M143 95v47m-59-47q22-2 42 6m-45 7q19-3 42 5m42-12q13-8 33-10m-31 23q17-9 35-9" stroke="#38788a" stroke-width="3"/>
  <path d="M178 80q9-4 19-4l5 34-11-5-8 9Z" fill="#ff9769"/>
  <path d="M264 127q-20-15-9-38 22 15 9 38Zm0 0q0-29 28-29-2 25-28 29Z" fill="#5dc6a6"/>
  <path d="M263 129v8m-10 2h28M13 145h17m-3-25-12-8m20-7-6-12" stroke="#19786e"/>
</svg>`;
