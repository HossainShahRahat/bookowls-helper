// "🚚 Pathao entry" on Shopify order pages.
// - Reads the order automatically when you open it.
// - "Dispatch with previous/next" orders start a combine list for that customer;
//   every other order of the same customer you open is added automatically.
// - Confirm the combined price, then "Send to Pathao" fills the open Pathao tab.
(function () {
  let button, panel, order, group;
  let lastSignature = '';
  let loadToken = 0;

  // ---------- small builders ----------
  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function copyRow(label, value, highlight) {
    const empty = value === '' || value === null || value === undefined;
    const row = el('div', 'boh-row' + (highlight ? ' boh-row-hl' : ''));
    const left = el('div');
    left.append(el('div', 'boh-label', label), el('div', 'boh-value', empty ? '—' : String(value)));
    const btn = el('button', 'boh-copy', 'Copy');
    btn.disabled = empty;
    btn.onclick = async () => {
      await navigator.clipboard.writeText(String(value));
      btn.textContent = '✓';
      setTimeout(() => (btn.textContent = 'Copy'), 1000);
    };
    row.append(left, btn);
    return row;
  }

  function groupSize() {
    return group ? Object.keys(group.orders).length : 0;
  }

  function mustConfirm() {
    return !order.confirmed && (order.needsConfirm || groupSize() > 1);
  }

  // ---------- price calculator ----------
  function priceCalculator() {
    const box = el('div', 'boh-calc');
    const rows = el('div');
    const totalEl = el('div', 'boh-calc-total');
    const extra = []; // manual prices typed here (not tied to an order)

    function sum() {
      return [...rows.querySelectorAll('input')].reduce((s, i) => s + (parseFloat(i.value) || 0), 0);
    }
    function updateTotal() {
      totalEl.textContent = `Total: ৳${Math.round(sum())}`;
    }

    function row(labelText, value, onChange, onRemove, isThis) {
      const r = el('div', 'boh-calc-row' + (isThis ? ' boh-calc-this' : ''));
      const input = el('input', 'boh-calc-input');
      input.type = 'number';
      input.min = '0';
      input.placeholder = '৳ amount';
      input.value = value === null || value === undefined ? '' : value;
      input.oninput = () => { updateTotal(); if (onChange) onChange(input.value); };
      r.append(el('span', 'boh-calc-label', labelText), input);
      if (onRemove) {
        const x = el('button', 'boh-calc-x', '×');
        x.title = 'Remove';
        x.onclick = () => { r.remove(); onRemove(); updateTotal(); };
        r.appendChild(x);
      }
      rows.appendChild(r);
      return input;
    }

    if (group) {
      box.appendChild(el('div', 'boh-calc-title', `🔗 Combined orders — ${group.name || group.phone}`));
      BOH.combine.list(group).forEach(o => {
        const isThis = o.orderId === order.orderId;
        row(
          `${o.orderName}${isThis ? ' (this)' : ''}`,
          o.price,
          v => BOH.combine.setPrice(group.key, o.orderId, parseFloat(v) || 0),
          isThis ? null : () => BOH.combine.removeOrder(group.key, o.orderId),
          isThis
        );
      });
    } else {
      box.appendChild(el('div', 'boh-calc-title', '🧮 Price'));
      row(`This order ${order.orderName}`, order.description === 'PAID' ? 0 : order.balance, null, null, true);
    }

    const addBtn = el('button', 'boh-btn boh-btn-light', '＋ Add more price');
    addBtn.onclick = () => {
      extra.push(1);
      const input = row(`Extra price ${extra.length}`, '', null, () => {}, false);
      input.focus();
      updateTotal();
    };

    const confirmBtn = el('button', 'boh-btn boh-btn-green', '✓ Confirm price');
    confirmBtn.onclick = async () => {
      const total = Math.round(sum());
      if (!window.confirm(`Amount to collect will be ৳${total}. Confirm?`)) return;
      const parts = [...rows.querySelectorAll('.boh-calc-row')].map(r =>
        `${r.querySelector('.boh-calc-label').textContent.replace(' (this)', '')} ৳${Math.round(parseFloat(r.querySelector('input').value) || 0)}`);
      order.amount = total;
      order.confirmed = true;
      order.combinedFrom = parts;
      order.warnings = order.warnings.filter(w => !/Amount left empty|Enter the amount manually|other order/i.test(w));
      if (group && groupSize() > 1) {
        order.orderName = BOH.combine.list(group).map(o => o.orderName).join('+');
      }
      await BOH.store.set('pendingPathaoOrder', order);
      render();
      BOH.emit('order', order, group);
      BOH.toast(`Price confirmed: ৳${total}`);
    };

    box.append(rows, addBtn, totalEl, confirmBtn);
    updateTotal();
    return box;
  }

  // ---------- send ----------
  async function sendToPathao() {
    order.autoFill = true;
    order.sentAt = Date.now();
    await BOH.store.set('pendingPathaoOrder', order);
    if (group) {
      await BOH.combine.clear(group.key); // this parcel is done
      group = null;
    }
    BOH.toast('Sent ✓ — go to your Pathao tab (Create Order page)');
    render();
    updateButton();
    BOH.emit('order', order, group);
  }

  // ---------- panel ----------
  function render() {
    if (panel) panel.remove();
    panel = el('div', 'boh-panel');

    const head = el('div', 'boh-panel-head', `🚚 Pathao entry ${order.orderName}`);
    const close = el('button', 'boh-close', '×');
    close.onclick = () => panel.remove();
    head.appendChild(close);
    panel.appendChild(head);

    order.warnings.forEach(w => panel.appendChild(el('div', 'boh-warn', '⚠️ ' + w)));

    if (group && !order.confirmed) {
      const n = groupSize();
      panel.appendChild(el('div', n > 1 ? 'boh-ok' : 'boh-warn', n > 1
        ? `🔗 ${n} orders of this customer combined: ৳${Math.round(BOH.combine.total(group))}`
        : '🔗 Waiting for this customer\'s other order — open it in Shopify and its Balance will be added here automatically.'));
    }
    if (order.confirmed && order.combinedFrom) {
      panel.appendChild(el('div', 'boh-ok', `✓ Confirmed: ${order.combinedFrom.join(' + ')} = ৳${order.amount}`));
    }
    if (order.sentAt) panel.appendChild(el('div', 'boh-ok', '✓ Sent to Pathao'));

    panel.append(
      copyRow('Recipient name', order.name),
      copyRow('Phone', order.phone),
      copyRow('Address', order.address),
      copyRow('Amount to collect', order.amount, true),
      copyRow('Item Description & Price', order.description, order.description === 'PAID')
    );

    const locked = mustConfirm();
    if (locked) panel.appendChild(priceCalculator());

    const footer = el('div', 'boh-footer');
    const send = el('button', 'boh-btn boh-btn-red boh-btn-big', '🚀 Send to Pathao');
    send.disabled = locked;
    send.onclick = sendToPathao;
    footer.appendChild(send);
    if (locked) footer.appendChild(el('div', 'boh-hint', 'Confirm the price first'));
    panel.appendChild(footer);

    panel.appendChild(el('div', 'boh-info',
      `Note: ${order.note || '(empty)'}\nShopify ${order.balanceText || 'Balance: not found'}`));

    document.body.appendChild(panel);
  }

  function updateButton() {
    const n = groupSize();
    button.textContent = n > 1 ? `🚚 Pathao entry · 🔗 ${n} orders ৳${Math.round(BOH.combine.total(group))}`
      : n === 1 ? '🚚 Pathao entry · 🔗 waiting for other order'
      : '🚚 Pathao entry';
    button.classList.toggle('boh-fab-combine', n > 0);
  }

  // Read the order + attach to the customer's combine list.
  async function load() {
    order = BOH.shopify.readOrder();
    group = await BOH.combine.attach(order);
    if (group && groupSize() > 1) {
      // Same-customer orders: remove the "check the other order" warning, the list does it now.
      order.warnings = order.warnings.filter(w => !/other order/i.test(w));
    }
    await BOH.store.set('pendingPathaoOrder', order);
    lastSignature = signature(order);
    updateButton();
    BOH.emit('order', order, group);
    BOH.log('order read:', order, 'group:', group);
  }

  function signature(o) {
    return [o.orderName, o.name, o.phone, o.address, o.balanceText, o.note].join('|');
  }

  // Shopify swaps pages without reloading. Wait until the NEW order is on screen
  // (address + balance found, and not still showing the previous order).
  async function autoLoad() {
    const token = ++loadToken;
    const started = Date.now();
    while (Date.now() - started < 15000) {
      await new Promise(r => setTimeout(r, 700));
      if (token !== loadToken || !BOH.shopify.isOrderPage()) return;
      const o = BOH.shopify.readOrder();
      const ready = o.name && o.address && o.balanceText; // real address on screen, not just buttons
      const stale = signature(o) === lastSignature && Date.now() - started < 5000;
      if (ready && !stale) break;
    }
    if (token !== loadToken) return;
    await load();
    // Auto-open the panel for combined orders so the running total is visible.
    if (group) render();

  }

  // Keep checking: Shopify (especially after a full page refresh) can finish
  // drawing the address, note or balance several seconds after the first read.
  // Every 2 s compare the page with what we read; update if it changed.
  function startWatcher() {
    BOH.every(2000, () => {
      if (!order || !BOH.shopify.isOrderPage() || order.confirmed || order.sentAt) return;
      const now = BOH.shopify.readOrder();
      if (!now.address || signature(now) === lastSignature) return;
      BOH.log('order changed on page — updating:', now.address);
      const panelOpen = panel && panel.isConnected;
      load().then(() => { if (panelOpen || group) render(); });
    });
  }

  async function openPanel() {
    await load();
    render();
  }

  function start() {
    button = el('button', 'boh-fab', '🚚 Pathao entry');
    button.onclick = openPanel;
    document.body.appendChild(button);

    let showButton = true;
    const applyButton = () => {
      button.style.display = BOH.shopify.isOrderPage() && showButton ? 'block' : 'none';
    };
    BOH.prefs.watch(p => { showButton = p.pathaoButton; applyButton(); });

    // Popup's "Pathao entry" button works even when the floating button is hidden
    chrome.runtime.onMessage.addListener(msg => {
      if (msg && msg.cmd === 'pathao' && BOH.shopify.isOrderPage()) openPanel();
    });

    BOH.onUrlChange(() => {
      const show = BOH.shopify.isOrderPage();
      applyButton();
      if (panel) panel.remove();
      order = null; // never compare the new page with the previous order
      group = null;
      button.textContent = '🚚 Pathao entry';
      button.classList.remove('boh-fab-combine');
      BOH.emit('leave');
      if (show) autoLoad();
    });

    startWatcher();

    // Other features can open this panel.
    BOH.pathaoPanel = { open: openPanel, show: () => order && render() };
  }

  BOH.register({ id: 'pathao-panel', name: 'Pathao entry panel', site: 'shopify', start });
})();
