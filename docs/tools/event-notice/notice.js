import { composeNotice } from './event-notice-text.js';

const app = document.querySelector('#notice-app');
const rows = document.querySelector('#notice-rows');
const template = document.querySelector('#notice-row');
const output = document.querySelector('#notice-output');
const issuesList = document.querySelector('#notice-issues');
const feedback = document.querySelector('#notice-feedback');
const copy = document.querySelector('#notice-copy');
const byId = id => document.getElementById(id);

function deadline(id) {
  const field = byId(id);
  const read = selector => field.querySelector(selector).value;
  const mode = read('[data-mode]');
  field.querySelector('[data-dates]').hidden = mode !== 'date';
  field.querySelector('[data-contact]').closest('label').hidden = id === 'general' && mode === 'none';
  return { mode, date: read('[data-date]'), time: read('[data-time]'), contact: read('[data-contact]') };
}

function refresh() {
  const input = {
    title: byId('notice-title').value, date: byId('notice-date').value,
    time: byId('notice-time').value, venue: byId('notice-venue').value,
    general: deadline('general'), accommodation: deadline('accommodation'),
    rows: Array.from(rows.children, row => ({
      method: row.dataset.method,
      condition: row.querySelector('[data-condition]').value,
      scenes: [...Array.from(row.querySelectorAll('input[type=checkbox]:checked'), box => box.value), row.querySelector('[data-custom]').value],
    })),
  };
  const { text, issues } = composeNotice(input);
  const notes = [];
  for (const item of [input.general, input.accommodation]) {
    if (input.date && item.mode === 'date' && item.date > input.date) {
      notes.push('開催日より後の期限があります。入力した日付をご確認ください。');
      break;
    }
  }
  if (input.general.mode === 'date' && input.accommodation.mode === 'date' && input.accommodation.date > input.general.date) {
    notes.push('配慮の連絡期限が一般の申込締切より後です。日付の順序をご確認ください。');
  }
  if (/^(?:電話|TEL)?[：:\s＋+（）()\d-]+$/i.test(input.accommodation.contact.trim()) && /\d/.test(input.accommodation.contact)) {
    notes.push('電話以外に、文字で連絡できる窓口も案内できるかご確認ください。');
  }
  if (!input.accommodation.contact.trim() && input.rows.some(row => row.condition === 'pending')) {
    notes.push('調整中の対応について問い合わせられる窓口があれば、配慮の連絡先に入力してください。');
  }
  output.value = issues.length ? '' : text;
  output.placeholder = issues.length ? '入力を確認すると案内文が表示されます。' : 'ここに案内文が表示されます。';
  copy.disabled = !output.value;
  const messages = [...issues, ...notes];
  if (issuesList.textContent !== messages.join('')) {
    issuesList.replaceChildren(...messages.map(message => {
      const li = document.createElement('li');
      li.textContent = message;
      return li;
    }));
    issuesList.hidden = !messages.length;
  }
  feedback.textContent = '';
}

app.addEventListener('input', refresh);
app.addEventListener('change', refresh);
app.addEventListener('click', event => {
  const add = event.target.closest('[data-add]');
  if (add) {
    const row = template.content.firstElementChild.cloneNode(true);
    row.dataset.method = add.dataset.add;
    row.querySelector('legend').textContent = add.dataset.add;
    row.querySelector('[data-remove]').setAttribute('aria-label', add.dataset.add + 'のこの条件を削除');
    rows.append(row);
    refresh();
    row.querySelector('select').focus();
    feedback.textContent = add.dataset.add + 'の入力欄を追加しました。';
  }
  const remove = event.target.closest('[data-remove]');
  if (remove) {
    const row = remove.closest('[data-method]');
    const method = row.dataset.method;
    row.remove();
    refresh();
    Array.from(app.querySelectorAll('[data-add]')).find(button => button.dataset.add === method).focus();
    feedback.textContent = method + 'の条件を削除しました。';
  }
});

copy.addEventListener('click', async () => {
  const text = output.value;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = '案内文をコピーしました。';
    return;
  } catch {
    output.focus();
    output.select();
    output.setSelectionRange(0, text.length);
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* Native selection is still available. */ }
    feedback.textContent = copied ? '案内文をコピーしました。' : '案内文を選択しました。長押しメニューまたは端末のコピー操作でコピーしてください。';
  }
});

refresh();
app.hidden = false;
