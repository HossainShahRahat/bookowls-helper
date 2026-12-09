// Small tweaks on Shopify's own order page (layout stays exactly Shopify's):
//  1. Phone numbers shown as 01XXXXXXXXX (no +880, no spaces, no minus)
//  2. Map icon next to the shipping address → Google Maps in a new tab
//  3. Checkbox beside each product. Tick the missing ones, press
//     "Add to missing" → written into the missing notepad as:
//        32258
//        Book name - Paperback
// Shopify redraws parts of the page often, so this re-applies every second.
(function () {
  let order = null, timer = null;
  let notepadText = '';
  const ticked = new Map(); // key → item, for this order page
  let addBtn = null;

  // +880 1732-959408 / +8801732959408 / 8801732 959408 / 01732-959408
  const PHONE = /(?<!\d)(?:\+?\s?88\s?0?\s?)?0?1[3-9]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/g; // not inside longer numbers

  const ICON_MAP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="#1a73e8"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7zm0 9.5c-1.4 0-2.5-1.1-2.5-2.5S10.6 6.5 12 6.5s2.5 1.1 2.5 2.5-1.1 2.5-2.5 2.5z"/></svg>';
  const ICON_STYLE = 'display:inline-flex;align-items:center;vertical-align:middle;margin-left:6px;padding:2px;border:0;background:none;cursor:pointer;line-height:0;';

  // First element in root (including shadow roots) where test(el) is true
  function findInTree(root, test) {
    let found = null;
    const walk = r => {
      for (const e of r.querySelectorAll('*')) {
        if (found) return;
        if (test(e)) { found = e; return; }
        if (e.shadowRoot) walk(e.shadowRoot);
      }
    };
    walk(root);
    return found;
  }

  /**
   * Make sure one of our elements of `kind` sits inside `target` (or right
   * after it when target is a link). Checks the page itself every time, so:
   *  - if Shopify redraws and deletes it, it is added again
   *  - if Shopify reuses the spot for something else (different `key`), it is rebuilt
   */
  function place(target, kind, key, create) {
    if (!target) return null;
    const after = target.tagName === 'A';
    const existing = after
      ? (target.nextElementSibling && target.nextElementSibling.getAttribute('data-boh-kind') === kind ? target.nextElementSibling : null)
      : [...target.children].find(c => c.getAttribute('data-boh-kind') === kind);
    if (existing && existing.getAttribute('data-boh-key') === key) return existing;
    if (existing) existing.remove();
    const el = create();
    el.setAttribute('data-boh', '');
    el.setAttribute('data-boh-kind', kind);
    el.setAttribute('data-boh-key', key);
    if (after) target.after(el); else target.appendChild(el);
    return el;
  }

  // ---------- 1. phone format ----------
  function fixPhones() {
    const walkRoot = root => {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (tw.nextNode()) nodes.push(tw.currentNode);
      nodes.forEach(n => {
        if (!n.textContent || !/\d{3}/.test(n.textContent)) return;
        if (n.parentElement && n.parentElement.closest('[data-boh], input, textarea, script, style, [contenteditable]')) return;
        const next = n.textContent.replace(PHONE, m => BOH.rules.cleanPhone(m) || m);
        if (next !== n.textContent) n.textContent = next;
      });
      root.querySelectorAll('*').forEach(el => el.shadowRoot && walkRoot(el.shadowRoot));
    };
    walkRoot(document.body);
  }

  // Shipping address as it is on the page right now (read once per tick).
  // The map uses this so it appears as soon as the address is drawn,
  // without waiting for the rest of the order (note, balance…).
  let shipCache = null;
  function shipping() {
    if (!shipCache) shipCache = BOH.dom.withoutOwn(() => BOH.shopify.readShipping()) || { addressLines: [], address: '' };
    return shipCache;
  }

  // ---------- 2. map icon ----------
  function addMapIcon() {
    const ship = shipping();
    if (!ship.address) return;
    const h = BOH.dom.findByText(BOH.shopify.SHIPPING_HEADING, 's-heading')[0];
    const host = h && BOH.dom.closest(h, el => /^s-(internal-)?section$/i.test(el.tagName));
    if (!host) return;

    // Put the icon right after the first address line; otherwise at the end of the section.
    const firstLine = (ship.addressLines || [])[0];
    const lineEl = firstLine && BOH.dom.all(host).filter(e => (e.innerText || '').trim() === firstLine).pop();
    const target = lineEl || host;

    const href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(BOH.rules.mapQuery(ship.addressLines, mapMode));

    // Remove an icon left on another line (e.g. Shopify moved things around)
    const stray = findInTree(host, e => e.getAttribute('data-boh-kind') === 'mapicon' && e.parentElement !== target);
    if (stray) stray.remove();

    const icon = place(target, 'mapicon', 'map', () => {
      const a = document.createElement('a');
      a.setAttribute('style', ICON_STYLE);
      a.title = 'Open in Google Maps';
      a.target = '_blank';
      a.rel = 'noopener';
      a.innerHTML = ICON_MAP; // fixed SVG, no page data
      a.addEventListener('click', e => e.stopPropagation());
      return a;
    });
    if (icon.href !== href) icon.href = href; // follows Address / Area choice
  }

  // ---------- 2b. small map preview under the address ----------
  // Address mode = road/block/area; Area mode = area names only (for messy addresses).
  let showMapPreview = true;
  let mapMode = 'address';

  const TAB = 'border:0;padding:3px 10px;font:600 12px system-ui,sans-serif;cursor:pointer;border-radius:6px;';
  const TAB_ON = TAB + 'background:#1a73e8;color:#fff;';
  const TAB_OFF = TAB + 'background:#eef1f6;color:#444;';

  function mapPreview() {
    const h = BOH.dom.findByText(BOH.shopify.SHIPPING_HEADING, 's-heading')[0];
    const host = h && BOH.dom.closest(h, el => /^s-(internal-)?section$/i.test(el.tagName));
    if (!host) return;
    let box = [...host.children].find(c => c.hasAttribute('data-boh-mapprev'));

    const ship = shipping();
    if (!showMapPreview || !ship.address) {
      if (box) box.remove();
      return;
    }

    const query = BOH.rules.mapQuery(ship.addressLines, mapMode);
    const src = chrome.runtime.getURL('map/map-frame.html') +
      '?z=' + (mapMode === 'area' ? 14 : 16) + '&q=' + encodeURIComponent(query);

    if (!box) {
      box = document.createElement('div');
      box.setAttribute('data-boh', '');
      box.setAttribute('data-boh-nohide', ''); // hiding the map makes it redraw
      box.setAttribute('data-boh-mapprev', '');
      box.setAttribute('style', 'margin-top:10px;');

      const bar = document.createElement('div');
      bar.setAttribute('data-boh', ''); // has text → hidden while the address is read
      bar.setAttribute('style', 'display:flex;align-items:center;gap:4px;margin-bottom:5px;');
      [['address', 'Address'], ['area', 'Area']].forEach(([m, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.setAttribute('data-mode', m);
        b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); BOH.prefs.set('mapMode', m); };
        bar.appendChild(b);
      });
      const q = document.createElement('span');
      q.setAttribute('data-q', '');
      q.setAttribute('style', 'font:12px system-ui,sans-serif;color:#777;margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;');
      bar.appendChild(q);

      const frameBox = document.createElement('div');
      frameBox.setAttribute('style', 'height:170px;border-radius:10px;overflow:hidden;border:1px solid #e3e3e3;background:#f4f4f4;');
      const frame = document.createElement('iframe');
      frame.setAttribute('style', 'width:100%;height:100%;border:0;display:block;');
      frameBox.appendChild(frame);

      box.append(bar, frameBox);
      host.appendChild(box);
    }

    box.querySelectorAll('button[data-mode]').forEach(b =>
      b.setAttribute('style', b.getAttribute('data-mode') === mapMode ? TAB_ON : TAB_OFF));
    const q = box.querySelector('[data-q]');
    const label = 'Map search: ' + query; // shortened for Google only; Pathao gets the full address
    if (q.textContent !== label) { q.textContent = label; q.title = label + '\n(only for the map — Pathao gets the full address)'; }
    const frame = box.querySelector('iframe');
    if (frame.getAttribute('src') !== src) frame.setAttribute('src', src); // new order or mode → new map
  }

  // ---------- 3. missing checkboxes ----------
  const BOX_STYLE = 'width:18px;height:18px;margin:0 0 0 8px;vertical-align:middle;cursor:pointer;accent-color:#d72c0d;';
  const BOX_DONE_STYLE = 'width:18px;height:18px;margin:0 0 0 8px;vertical-align:middle;accent-color:#1f8a4c;';

  function keyOf(item) {
    return [order.orderName, item.title, item.variant].join('|');
  }

  function entryOf(item) {
    return { sku: order.orderName, title: item.title, variant: item.variant };
  }

  function styleBox(box, item) {
    const written = BOH.missing.has(notepadText, entryOf(item));
    box._bohWritten = written; // shown green + ticked; clicks ignored
    box.checked = written || ticked.has(keyOf(item));
    box.title = written ? 'Already in missing notepad' : 'Tick if missing';
    box.setAttribute('style', written ? BOX_DONE_STYLE : BOX_STYLE);
  }

  function addCheckboxes() {
    if (!order) return;
    const rows = BOH.dom.withoutOwn(() => BOH.shopify.lineItemRows());
    for (const { row, item } of rows) {
      const titleEl = BOH.dom.all(row).filter(e => (e.innerText || '').trim() === item.title).pop();
      if (!titleEl) continue;
      place(titleEl, 'missbox', keyOf(item), () => {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.setAttribute('data-boh-missbox', '1');
        box._bohItem = item;
        styleBox(box, item);
        box.addEventListener('click', ev => {
          ev.stopPropagation();
          if (box._bohWritten) { ev.preventDefault(); BOH.toast('Already in missing notepad', 'warn'); }
        });
        box.addEventListener('change', () => {
          if (!order) return;
          if (box.checked) ticked.set(keyOf(box._bohItem), box._bohItem);
          else ticked.delete(keyOf(box._bohItem));
          updateAddButton();
        });
        return box;
      });
    }
  }

  function allBoxes() {
    const out = [];
    const walk = r => r.querySelectorAll('*').forEach(e => {
      if (e.hasAttribute('data-boh-missbox')) out.push(e);
      if (e.shadowRoot) walk(e.shadowRoot);
    });
    walk(document);
    return out;
  }

  function updateAddButton() {
    const n = ticked.size;
    addBtn.textContent = `📝 Add ${n} to missing`;
    addBtn.style.display = n && BOH.shopify.isOrderPage() ? 'block' : 'none';
  }

  async function addTicked() {
    if (!order) return; // page is changing to another order
    const items = [...ticked.values()].map(entryOf);
    if (!items.length) return;
    const added = await BOH.missing.addMany(items);
    notepadText = await BOH.missing.text();
    ticked.clear();
    allBoxes().forEach(b => styleBox(b, b._bohItem));
    updateAddButton();
    BOH.toast(added ? `${added} added to missing notepad` : 'Already in missing notepad', added ? 'ok' : 'warn');
    if (BOH.notepad) BOH.notepad.open();
  }

  function tick() {
    if (!BOH.shopify.isOrderPage()) return;
    shipCache = null;
    for (const step of [fixPhones, addMapIcon, mapPreview, addCheckboxes]) {
      try { step(); } catch (e) {
        if (!BOH.alive() || BOH.isInvalidated(e)) return BOH.shutdown();
        console.warn('[BOH] tweak failed:', step.name, e);
      }
    }
  }

  async function start() {
    notepadText = await BOH.missing.text();

    addBtn = document.createElement('button');
    addBtn.className = 'boh-add-missing';
    addBtn.setAttribute('data-boh', '');
    addBtn.onclick = addTicked;
    document.body.appendChild(addBtn);
    updateAddButton();

    BOH.on('order', o => { order = o; tick(); });
    BOH.on('leave', () => { order = null; ticked.clear(); updateAddButton(); });
    chrome.storage.onChanged.addListener(changes => {
      const c = changes[BOH.missing.KEY];
      if (!c) return;
      notepadText = c.newValue || '';
      // Lines removed from the notepad → their boxes can be ticked again
      allBoxes().forEach(b => b._bohItem && order && styleBox(b, b._bohItem));
    });
    BOH.prefs.watch(p => { showMapPreview = p.mapPreview; mapMode = p.mapMode; tick(); });
    if (!timer) timer = BOH.every(1000, tick);

    // When Shopify draws something new, run soon (max ~3x per second)
    let pending = false, last = 0;
    new MutationObserver(() => {
      if (pending || BOH.isShutDown || !BOH.shopify.isOrderPage()) return;
      pending = true;
      setTimeout(() => { pending = false; last = Date.now(); tick(); }, Math.max(150, 350 - (Date.now() - last)));
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  BOH.register({ id: 'shopify-tweaks', name: 'Shopify page tweaks', site: 'shopify', start });
})();
