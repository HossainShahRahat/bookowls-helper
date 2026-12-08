const text = document.getElementById('text');
const count = document.getElementById('count');
let saveTimer;

function updateCount() {
  const n = BOH.missing.count(text.value);
  count.textContent = n ? `(${n})` : '';
}

text.oninput = () => {
  updateCount();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => BOH.missing.setText(text.value), 300);
};

document.getElementById('copy').onclick = async e => {
  await navigator.clipboard.writeText(text.value);
  e.target.textContent = '✓ Copied';
  setTimeout(() => (e.target.textContent = 'Copy all'), 1200);
};

document.getElementById('clear').onclick = async () => {
  if (!text.value.trim() || !confirm('Clear the whole missing notepad?')) return;
  text.value = '';
  updateCount();
  await BOH.missing.setText('');
};

(async () => {
  text.value = await BOH.missing.text();
  updateCount();
  text.focus();
  text.scrollTop = text.scrollHeight;
})();

// ---------- Pathao entry (works even when the page button is hidden) ----------
document.getElementById('pathao').onclick = async () => {
  const msg = document.getElementById('pathaoMsg');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    await chrome.tabs.sendMessage(tab.id, { cmd: 'pathao' });
    window.close();
  } catch (e) {
    msg.textContent = 'Open a Shopify order or the Pathao Create Order page first (refresh it if just updated).';
  }
};

// ---------- show / hide options ----------
(async () => {
  const prefs = await BOH.prefs.get();
  document.querySelectorAll('[data-pref]').forEach(box => {
    box.checked = prefs[box.dataset.pref];
    box.onchange = () => BOH.prefs.set(box.dataset.pref, box.checked);
  });
})();
