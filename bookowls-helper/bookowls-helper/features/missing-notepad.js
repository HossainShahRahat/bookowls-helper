// Missing notepad panel (Shopify + Pathao).
// Opened by the "📚 Missing" badge or after pressing "Add to missing".
// Free text: edit anything, Copy all anytime. Saved automatically.
(function () {
  let panel, textarea, countEl, saveTimer;

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function build() {
    panel = el('div', 'boh-notepad');
    panel.setAttribute('data-boh', '');

    const head = el('div', 'boh-panel-head boh-notepad-head');
    const title = el('span', null, '📝 Missing notepad ');
    countEl = el('span', 'boh-notepad-count');
    title.appendChild(countEl);
    const close = el('button', 'boh-close', '×');
    close.onclick = () => (panel.style.display = 'none');
    head.append(title, close);

    textarea = el('textarea', 'boh-notepad-text');
    textarea.placeholder = 'Tick books on an order, press "Add to missing" — or type here.';
    textarea.spellcheck = false;
    textarea.oninput = () => {
      updateCount();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => BOH.missing.setText(textarea.value), 400);
    };

    const foot = el('div', 'boh-notepad-foot');
    const copy = el('button', 'boh-btn boh-btn-green', 'Copy all');
    copy.onclick = async () => {
      await navigator.clipboard.writeText(textarea.value);
      copy.textContent = '✓ Copied';
      setTimeout(() => (copy.textContent = 'Copy all'), 1200);
    };
    const clear = el('button', 'boh-btn boh-btn-light', 'Clear');
    clear.onclick = async () => {
      if (!textarea.value.trim() || !window.confirm('Clear the whole missing notepad?')) return;
      textarea.value = '';
      updateCount();
      await BOH.missing.setText('');
    };
    foot.append(copy, clear);

    panel.append(head, textarea, foot);
    panel.style.display = 'none';
    document.body.appendChild(panel);
  }

  function updateCount() {
    const n = BOH.missing.count(textarea.value);
    countEl.textContent = n ? `(${n})` : '';
  }

  async function open() {
    if (!panel) build();
    textarea.value = await BOH.missing.text();
    updateCount();
    panel.style.display = 'flex';
    textarea.focus();
    textarea.scrollTop = textarea.scrollHeight;
  }

  function start() {
    BOH.notepad = { open };
    // Keep in sync when another tab or the popup changes it
    chrome.storage.onChanged.addListener(changes => {
      const c = changes[BOH.missing.KEY];
      if (!c || !panel || document.activeElement === textarea) return;
      textarea.value = c.newValue || '';
      updateCount();
    });
  }

  BOH.register({ id: 'missing-notepad-shopify', name: 'Missing notepad', site: 'shopify', start });
  BOH.register({ id: 'missing-notepad-pathao', name: 'Missing notepad', site: 'pathao', start });
})();
