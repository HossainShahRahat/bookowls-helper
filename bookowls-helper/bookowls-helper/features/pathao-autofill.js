// Fills Pathao's "Create Order" form with the order sent from Shopify.
// Works with a Pathao tab that is ALREADY open: when Shopify sends an order,
// this tab hears it and fills the form. NEVER clicks submit.
(function () {
  const MAX_AGE_MS = 30 * 60 * 1000; // ignore orders older than 30 minutes

  // Which Pathao field gets which order value.
  // `selector` = exact box on Pathao's form (from the real page, Dec 2026).
  // `match` = backup: find by the label text above the box, if Pathao changes.
  // Order matters: the address goes in first (Pathao then picks the area and
  // redraws Delivery Details); Amount to Collect goes in LAST.
  const FIELDS = [
    { key: 'name',        label: 'Recipient name',    selector: 'input[name="recipient_name"]',
      match: /recipient.?s?\s*name/i },
    { key: 'phone',       label: 'Phone',             selector: 'input[name="recipient_phone"]',
      match: /recipient.?s?\s*phone/i, avoid: /secondary/i },
    { key: 'address',     label: 'Address',           selector: 'textarea[placeholder*="full address" i]',
      match: /recipient.?s?\s*address/i },
    { key: 'description', label: 'Item description',  selector: 'textarea[placeholder*="items" i]',
      match: /item\s*description/i },
    { key: 'amount',      label: 'Amount to collect', selector: 'input[type="number"][placeholder*="amount" i]',
      match: /amount\s*to\s*collect/i }
  ];

  const GUARD_MS = 10000;   // keep values in place this long after filling
  const GUARD_STEP = 500;

  let running = false;

  function isCreatePage() {
    return /\/orders\/create/.test(location.pathname);
  }

  // Find the label that belongs to THIS input only. Climbs up while the
  // container holds just this one input, so it never borrows a neighbour's label.
  function labelOf(el) {
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) return l.innerText.trim();
    }
    const wrap = el.closest('label');
    if (wrap) return wrap.innerText.trim();

    let p = el.parentElement, text = '';
    for (let i = 0; i < 6 && p; i++, p = p.parentElement) {
      if (p.querySelectorAll('input, textarea, select').length > 1) break;
      const l = p.querySelector('label, [class*="label" i]');
      if (l && l.innerText.trim()) return l.innerText.trim();
      const t = (p.innerText || '').trim();
      if (t && t.length < 80) text = t;
    }
    return text;
  }

  function describe(el) {
    return [labelOf(el), el.placeholder, el.name, el.id, el.getAttribute('aria-label')]
      .filter(Boolean).join(' | ');
  }

  function candidates() {
    return [...document.querySelectorAll('input, textarea')].filter(el =>
      !['hidden', 'checkbox', 'radio', 'submit', 'button', 'file'].includes(el.type) &&
      !el.disabled && !el.readOnly && el.offsetParent !== null
    );
  }

  // React/Vue forms ignore el.value = x. This sets it the way a real user would.
  function setValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  // The box for field f right now (Pathao may have replaced it since last time)
  function findTarget(f) {
    const visible = candidates();
    return [...document.querySelectorAll(f.selector)].find(el => visible.includes(el)) ||
      visible.find(el => {
        const text = labelOf(el);
        return f.match.test(text) && !(f.avoid && f.avoid.test(text));
      }) || null;
  }

  function hasValue(v) {
    return !(v === '' || v === null || v === undefined);
  }

  // Put one value in. Returns 'filled' | 'missing' | 'empty'.
  function fillOne(f, value) {
    if (!hasValue(value)) return 'empty';
    const target = findTarget(f);
    if (!target) return 'missing';
    if (target.value !== String(value)) setValue(target, value);
    target.classList.add('boh-filled');
    // Pathao box with a length limit → it may have cut the text
    if (target.maxLength > 0 && String(value).length > target.maxLength) return 'cut';
    return 'filled';
  }

  function fill(order) {
    return FIELDS.map(f => ({ f, value: order[f.key], status: fillOne(f, order[f.key]), refills: 0 }));
  }

  /**
   * For a few seconds after filling, keep checking. Pathao redraws parts of the
   * form (e.g. after it picks the delivery area from the address), which can
   * wipe a value or replace a box. Put the value back, or fill a box that was
   * locked at first. A box the user typed in is left alone.
   */
  function guard(order, results, onChange) {
    const touched = new Set();
    const onUserInput = e => {
      if (!e.isTrusted) return; // our own filling is not "user typing"
      for (const r of results) if (findTarget(r.f) === e.target) touched.add(r.f.key);
    };
    document.addEventListener('input', onUserInput, true);

    const started = Date.now();
    const timer = setInterval(() => {
      if (!BOH.alive()) { clearInterval(timer); return BOH.shutdown(); }
      let changed = false;
      for (const r of results) {
        if (!hasValue(r.value) || touched.has(r.f.key)) continue;
        const target = findTarget(r.f);
        if (!target) {
          if (r.status !== 'missing') { r.status = 'missing'; changed = true; }
          continue;
        }
        if (target === document.activeElement) continue; // user is in this box
        if (target.value !== String(r.value) || r.status !== 'filled') {
          if (r.status === 'filled') r.refills++;
          setValue(target, r.value);
          target.classList.add('boh-filled');
          r.status = 'filled';
          changed = true;
        }
      }
      if (changed) onChange();
      if (Date.now() - started > GUARD_MS) {
        clearInterval(timer);
        document.removeEventListener('input', onUserInput, true);
        onChange();
      }
    }, GUARD_STEP);
  }

  // Saves every Pathao field to a file — attach it to Claude to fix matching.
  function downloadFieldReport() {
    const fields = [...document.querySelectorAll('input, textarea, select')]
      .filter(el => el.type !== 'hidden')
      .map(el => ({
        tag: el.tagName.toLowerCase(), type: el.type || '', id: el.id, name: el.name,
        placeholder: el.placeholder, detected: describe(el),
        visible: el.offsetParent !== null, disabled: el.disabled, readOnly: el.readOnly,
        classes: String(el.className).slice(0, 80),
        parentText: (el.parentElement?.parentElement?.innerText || '').trim().slice(0, 120)
      }));
    const blob = new Blob([JSON.stringify({ url: location.href, fields }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pathao-report.json';
    a.click();
  }

  function showResult(order, results) {
    document.querySelector('.boh-pathao-result')?.remove();
    const box = document.createElement('div');
    box.className = 'boh-panel boh-pathao-result';

    const head = document.createElement('div');
    head.className = 'boh-panel-head';
    head.textContent = `Filled from Shopify ${order.orderName || ''}`;
    const close = document.createElement('button');
    close.className = 'boh-close';
    close.textContent = '×';
    close.onclick = () => box.remove();
    head.appendChild(close);
    box.appendChild(head);

    (order.warnings || []).forEach(w => {
      const d = document.createElement('div');
      d.className = 'boh-warn';
      d.textContent = '⚠️ ' + w;
      box.appendChild(d);
    });
    if (order.combinedFrom) {
      const d = document.createElement('div');
      d.className = 'boh-ok';
      d.textContent = `✓ Combined price: ${order.combinedFrom.join(' + ')} = ৳${order.amount}`;
      box.appendChild(d);
    }

    // One row per field. Anything not filled gets a Copy button as backup.
    results.forEach(r => {
      const row = document.createElement('div');
      row.className = 'boh-row' + (r.status === 'missing' ? ' boh-row-bad' : '');
      const left = document.createElement('div');
      const icon = r.status === 'filled' ? '✓' : r.status === 'missing' ? '✗' : '–';
      const label = document.createElement('div');
      label.className = 'boh-label';
      const note = r.status === 'missing' ? ' — not found, paste it'
        : r.status === 'cut' ? ' — too long for Pathao\'s box, check the end'
        : r.refills ? ` — Pathao cleared it, filled again (${r.refills}×)`
        : r.status === 'empty' && r.f.key === 'amount' ? ' — no amount sent: confirm the price in Shopify first'
        : '';
      label.textContent = `${icon} ${r.f.label}${note}`;
      const val = document.createElement('div');
      val.className = 'boh-value';
      val.textContent = r.status === 'empty' ? '—' : String(r.value);
      left.append(label, val);
      row.appendChild(left);

      if (r.status === 'missing' || r.status === 'cut') {
        const btn = document.createElement('button');
        btn.className = 'boh-copy';
        btn.textContent = 'Copy';
        btn.onclick = async () => {
          await navigator.clipboard.writeText(String(r.value));
          btn.textContent = '✓';
        };
        row.appendChild(btn);
      }
      box.appendChild(row);
    });

    const info = document.createElement('div');
    info.className = 'boh-info';
    info.textContent = 'Now select City / Zone / Area, check everything, then submit.';
    box.appendChild(info);

    if (results.some(r => r.status === 'missing')) {
      const footer = document.createElement('div');
      footer.className = 'boh-footer';
      const dl = document.createElement('button');
      dl.className = 'boh-btn boh-btn-light boh-btn-big';
      dl.textContent = '⬇ Save field report (send to Claude)';
      dl.onclick = downloadFieldReport;
      footer.appendChild(dl);
      box.appendChild(footer);
    }

    document.body.appendChild(box);
  }

  async function getFreshOrder() {
    const order = await BOH.store.get('pendingPathaoOrder', null);
    if (!order) return null;
    if (Date.now() - (order.sentAt || order.readAt || 0) > MAX_AGE_MS) return null;
    return order;
  }

  // Pathao builds its form after the page opens, so wait for inputs to appear.
  function waitForForm(timeoutMs = 15000) {
    return new Promise(resolve => {
      const startedAt = Date.now();
      const timer = setInterval(() => {
        if (!BOH.alive()) { clearInterval(timer); return BOH.shutdown(); }
        if (candidates().length >= 3 || Date.now() - startedAt > timeoutMs) {
          clearInterval(timer);
          setTimeout(resolve, 400);
        }
      }, 300);
    });
  }

  async function run(manual) {
    if (running) return;
    const order = await getFreshOrder();
    if (!order) {
      if (manual) BOH.toast('No recent order from Shopify. Click 🚚 Pathao entry on Shopify first.', 'warn');
      return;
    }
    if (!manual && !order.autoFill) return;
    if (!isCreatePage()) {
      BOH.toast(`Order ${order.orderName} received — open Create Order to fill it`, 'warn');
      return; // will fill when you open the Create Order page
    }

    running = true;
    try {
      await waitForForm();
      const results = fill(order);
      showResult(order, results);
      guard(order, results, () => showResult(order, results));
      order.autoFill = false; // don't fill again on refresh
      await BOH.store.set('pendingPathaoOrder', order);
    } finally {
      running = false;
    }
  }

  function start() {
    const btn = document.createElement('button');
    btn.className = 'boh-fab';
    btn.textContent = '📋 Fill from Shopify';
    btn.onclick = () => run(true);
    document.body.appendChild(btn);

    // Opening / moving to the Create Order page
    let showButton = true;
    const applyButton = () => (btn.style.display = isCreatePage() && showButton ? 'block' : 'none');
    BOH.prefs.watch(p => { showButton = p.pathaoButton; applyButton(); });

    // Popup's "Pathao entry" button = Fill from Shopify on this page
    chrome.runtime.onMessage.addListener(msg => {
      if (msg && msg.cmd === 'pathao' && isCreatePage()) run(true);
    });

    BOH.onUrlChange(() => {
      applyButton();
      if (isCreatePage()) run(false);
    });

    // Shopify tab pressed "Send to Pathao" while this tab was already open
    chrome.storage.onChanged.addListener(changes => {
      const c = changes.pendingPathaoOrder;
      if (c && c.newValue && c.newValue.autoFill) run(false);
    });
  }

  BOH.register({ id: 'pathao-autofill', name: 'Pathao auto-fill', site: 'pathao', start });
})();
