// Reads the data we need from a Shopify order page.
// Based on the real Book Owls order page (Dec 2026 Shopify admin):
//   - Section titles are <s-heading> elements ("Shipping address", "Notes")
//   - Each section's content is inside the nearest <s-internal-section>
//   - "Balance" is a text element; the amount sits next to it
window.BOH = window.BOH || {};

BOH.shopify = {
  isOrderPage() {
    return /\/orders\/\d+/.test(location.pathname);
  },

  // Full text of the section that has this heading, without the heading itself.
  // Names of Shopify's own small buttons/links inside sections. They are text
  // on the page too (for screen readers) and must never be read as data.
  UI_LABELS: /^(edit( shipping| billing)? address|copy( address| phone( number)?| email)?|view on map|view map|edit|change|manage|show (more|less)|more actions|review address issues?|no phone number|same as shipping address)$/i,

  // Text of the section under this heading, without the heading and Shopify's
  // button labels. useShadowText: also read hidden parts (only for Notes).
  sectionText(headingRegex, useShadowText) {
    const headings = BOH.dom.findByText(headingRegex, 's-heading');
    if (!headings.length) return null; // section not found on page

    // Shopify can have more than one box with this heading (e.g. a copy inside
    // the Customer card, or a hidden edit form). Use the visible one with the
    // least extra text = the box that belongs to this heading.
    const texts = [];
    for (const heading of headings) {
      const section = BOH.dom.closest(heading, el => /^s-(internal-)?section$/i.test(el.tagName));
      if (!section) continue;
      let text = (section.innerText || '').trim();
      if (!text && useShadowText) text = BOH.dom.deepText(section);
      const clean = text
        .split('\n')
        .map(l => l.trim())
        .filter(l => l && !headingRegex.test(l) && !this.UI_LABELS.test(l))
        .join('\n');
      texts.push({ clean, visible: section.getClientRects().length > 0 });
    }
    if (!texts.length) return null;
    const pool = texts.filter(x => x.visible && x.clean).length ? texts.filter(x => x.visible && x.clean)
               : texts.filter(x => x.clean).length ? texts.filter(x => x.clean) : texts;
    pool.sort((a, b) => a.clean.length - b.clean.length);
    return pool[0].clean;
  },

  readNote() {
    const raw = this.sectionText(/^Notes?$/i, true);
    if (raw === null) return { found: false, note: '' };

    const note = raw
      .split('\n')
      .filter(l => !/^(No notes( from customer)?|Edit|Cancel|Save|\d+\/5000|Instructions for this order.*)$/i.test(l))
      .join('\n')
      .trim();
    return { found: true, note };
  },

  // Matches "Shipping address" and "Shipping and billing address" (also "&", "addresses").
  SHIPPING_HEADING: /^Shipping(\s+(and|&)\s+billing)?\s+address(es)?$/i,

  readShipping() {
    const raw = this.sectionText(this.SHIPPING_HEADING);
    if (raw === null) return null;
    return BOH.rules.parseShippingAddress(raw);
  },

  readBalance() {
    const labels = BOH.dom.findByText(/^Balance$/i);
    for (const label of labels) {
      let el = label;
      for (let i = 0; i < 5 && el; i++) {
        const m = (el.innerText || '').match(/Balance\s*(?:৳|Tk\.?|BDT)?\s*([\d,]+(?:\.\d+)?)/i);
        if (m) return m[0];
        el = BOH.dom.up(el);
      }
    }
    return '';
  },

  // Order number, e.g. "32258". Shopify shows it as the page's big heading (h1)
  // and in the tab title "Book Owls bd · Orders · 32258 · Shopify".
  readOrderName() {
    const looksLikeNumber = s => /^#?\s*[A-Za-z]{0,4}-?\d{3,}$/.test(s);
    const clean = s => s.replace(/^#\s*/, '').trim();

    // 1) Page heading — updates together with the page, so it's never stale.
    const h1 = BOH.dom.all().find(el => el.tagName === 'H1' && looksLikeNumber((el.innerText || '').trim()));
    if (h1) return clean(h1.innerText.trim());

    // 2) Tab title
    const part = document.title.split('·').map(s => s.trim()).find(looksLikeNumber);
    return part ? clean(part) : '';
  },

  // Product lines. Each Shopify line reads like:
  //   "SNSN13 - A5 notebook ( Teal )\nDotted pages\nUnit price\n৳130.00\n×\n2\nTotal\n৳260.00"
  readLineItems() {
    return this.lineItemRows().map(r => r.item);
  },

  // [{ row: <element>, item: {...} }] — the element is used to add buttons.
  lineItemRows() {
    const seen = new Set();
    const items = [];
    for (const label of BOH.dom.findByText(/^Unit price$/i)) {
      let row = label;
      for (let i = 0; i < 8 && row; i++) {
        row = BOH.dom.up(row);
        if (!row) break;
        const txt = (row.innerText || '').trim();
        if ((txt.match(/Unit price/gi) || []).length > 1) { row = null; break; } // climbed too far
        if (!/^Unit price/i.test(txt) && txt.includes('×')) break;
      }
      if (!row) continue;
      const text = row.innerText.trim();
      if (seen.has(text)) continue;
      seen.add(text);
      const item = this.parseLineItem(text);
      if (item) items.push({ row, item });
    }
    return items;
  },

  parseLineItem(text) {
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
    const up = lines.findIndex(l => /^Unit price$/i.test(l));
    if (up < 1) return null;
    const head = lines.slice(0, up);
    const title = head.shift();
    let sku = '';
    const variantParts = [];
    head.forEach(l => {
      const m = l.match(/^SKU:?\s*(.+)$/i);
      if (m) sku = m[1].trim();
      else variantParts.push(l);
    });
    const after = lines.slice(up + 1);
    const money = s => /^(৳|Tk|BDT)/i.test(s);
    const unitPrice = after.find(money) || '';
    const x = after.indexOf('×');
    const qty = x >= 0 ? parseInt(after[x + 1], 10) || 1 : 1;
    const t = after.findIndex(l => /^Total$/i.test(l));
    const total = t >= 0 ? (after.slice(t + 1).find(money) || '') : '';
    return { title, variant: variantParts.join(' · '), sku, unitPrice, qty, total };
  },

  // Payment card: Subtotal / Shipping / Discount / Total / Paid / Balance
  readPaymentSummary() {
    const balance = BOH.dom.findByText(/^Balance$/i)[0];
    if (!balance) return null;
    const card = BOH.dom.closest(balance, el => /Subtotal/i.test(el.innerText || '') && /Balance/i.test(el.innerText || ''), 10);
    if (!card) return null;
    const LABELS = /^(Subtotal|Shipping|Discount|Taxes?|Total|Paid|Balance|Refunded|Net payment)$/i;
    const out = { lines: [] };
    let current = null;
    for (const line of card.innerText.split('\n').map(l => l.trim()).filter(Boolean)) {
      if (LABELS.test(line)) { current = { label: line, detail: '', amount: '' }; out.lines.push(current); continue; }
      if (!current) continue;
      if (/^-?\s*(৳|Tk|BDT)/i.test(line)) { if (!current.amount) current.amount = line; }
      else if (!current.detail) current.detail = line;
    }
    return out;
  },

  // Everything together + Book Owls rules applied.
  readOrder() {
    return BOH.dom.withoutOwn(() => this._readOrder());
  },

  _readOrder() {
    const shipping = this.readShipping();
    const noteInfo = this.readNote();
    const balanceText = this.readBalance();
    const decision = BOH.rules.decide(noteInfo.note, balanceText);

    const warnings = [];
    if (decision.warning) warnings.push(decision.warning);
    if (!shipping) warnings.push('Shipping address not found on this page.');
    else if (!shipping.phone) warnings.push('Phone number not found or not a valid BD number.');
    if (!noteInfo.found) warnings.push('Notes section not found — check the note yourself.');

    return {
      orderName: this.readOrderName(),
      orderUrl: location.href,
      name: shipping ? shipping.name : '',
      phone: shipping ? shipping.phone : '',
      address: shipping ? shipping.address : '',
      addressLines: shipping ? shipping.addressLines : [],
      note: noteInfo.note,
      balanceText,
      balance: BOH.rules.parseMoney(balanceText),
      mode: decision.mode,                       // 'normal' | 'paid' | 'hold'
      dispatch: !!decision.dispatch,             // note says dispatch with previous/next
      orderId: (location.pathname.match(/orders\/(\d+)/) || [])[1] || '',
      needsConfirm: decision.amount === '',      // staff must confirm the price
      confirmed: false,
      amount: decision.amount,
      description: decision.description,
      warnings,
      items: this.readLineItems(),
      payment: this.readPaymentSummary(),
      readAt: Date.now()
    };
  }
};
