// Book Owls business rules for Shopify → Pathao entry.
// Pure functions: they only take text and return results, so they are easy to test.
window.BOH = window.BOH || {};

BOH.rules = {
  // Words in the note that mean "combine with another order"
  DISPATCH_WITH: /\b(dispatch|dispach|dispatched|send|ship|deliver)\w*\s+(it\s+)?(with|w\/)\s+(the\s+)?(previous|prev|next|other|another|old|last)\b/i,

  // Words that mean "NOT fully paid" — must be checked before "paid"
  NOT_FULLY_PAID: /\b(un\s*paid|not\s+paid|partial(ly)?\s+paid|half\s+paid|advance(\s+paid)?|due)\b/i,

  // "paid" as a whole word (does not match "unpaid"), or Bangla "পেইড"
  PAID: /\bpaid\b|পেইড/i,

  // Lines to throw away from the Shopify shipping address card
  JUNK_LINES: /^(review address issues?|same as shipping address|view (on )?map|copy( address)?|edit( shipping| billing)?( address)?|no phone number)$/i,

  /**
   * Decide the amount to collect from the order note.
   * Returns:
   *   { mode: 'normal' }                       → use the order amount
   *   { mode: 'paid', amount: 0, description: 'PAID' }
   *   { mode: 'hold', amount: '', warning }    → ONLY for "dispatch with previous/next": staff enters the price
   */
  analyzeNote(note) {
    const text = String(note || '').trim();

    // Rule 1: dispatch with previous/next → no amount, warn.
    if (this.DISPATCH_WITH.test(text)) {
      const alsoPaid = this.PAID.test(text) && !this.NOT_FULLY_PAID.test(text);
      return {
        mode: 'hold',
        dispatch: true,
        amount: '',
        description: alsoPaid ? 'PAID' : '',
        warning: 'Note says dispatch with another order. Amount left empty — the price might be higher, check the other order.'
      };
    }

    // "unpaid", "not paid", "advance paid 200", "partial", "due" are NOT paid:
    // use the Shopify Balance as normal (no manual entry).
    if (this.NOT_FULLY_PAID.test(text)) {
      return { mode: 'normal' };
    }

    // Rule 2: paid → collect 0, description PAID.
    if (this.PAID.test(text)) {
      return { mode: 'paid', amount: 0, description: 'PAID' };
    }

    return { mode: 'normal' };
  },

  // "৳1,250.00", "BDT 1,250", "Tk 1250.50" → 1250 (rounded). Returns null if no number.
  parseMoney(text) {
    const m = String(text || '').replace(/,/g, '').match(/\d+(\.\d+)?/);
    return m ? Math.round(parseFloat(m[0])) : null;
  },

  /**
   * Final decision for the Pathao form.
   *  - PAID only from the note ("paid" → 0). Shopify's own Paid status is ignored:
   *    staff sometimes mark orders paid in Shopify by hand.
   *  - "dispatch with previous/next" → staff enters the price.
   *  - Otherwise: Shopify Balance. No Balance line (e.g. marked paid by hand) → Total.
   * Returns { mode, dispatch, amount, description, warning, source }
   */
  decide(note, balanceText, totalText) {
    const n = this.analyzeNote(note);
    if (n.mode !== 'normal') {
      return { mode: n.mode, dispatch: !!n.dispatch, amount: n.amount, description: n.description || '', warning: n.warning || '', source: '' };
    }
    const balance = this.parseMoney(balanceText);
    const total = this.parseMoney(totalText);

    if (balance !== null) {
      const warning = balance === 0 && total > 0
        ? `Shopify Balance is ৳0 but the note doesn't say paid — check this order (Total ৳${total}).`
        : '';
      return { mode: 'normal', amount: balance, description: '', warning, source: 'balance' };
    }
    if (total !== null) {
      return { mode: 'normal', amount: total, description: '', warning: '', source: 'total' };
    }
    // Shopify shows no price at all (very rare)
    return { mode: 'hold', amount: '', description: '', warning: 'Could not read the price from Shopify. Enter the amount manually.', source: '' };
  },

  /**
   * Clean a customer address so Google Maps can find it.
   * mode 'address' → road / block / area / city   (e.g. "Road 13, Block C, Banasree, Rampura, Dhaka 1219, Bangladesh")
   * mode 'area'    → only area names + city          (e.g. "Block C, Banasree, Rampura, Dhaka, Bangladesh")
   */
  mapQuery(lines, mode = 'address') {
    let text = (Array.isArray(lines) ? lines.join(', ') : String(lines || ''))
      .replace(/\([^)]*\)?|\[[^\]]*\]?/g, ',')      // (directions in brackets)
      .replace(/\b(dhaka)\s*-\s*(\d{4})\b/gi, '$1 $2') // Dhaka-1219 → Dhaka 1219
      .replace(/[;|\n]/g, ',');

    const INSTRUCTION = /\b(diye|dhuk|hobe|jabe|call|phone|beside|pashe|samne|opposite|er\s+pashe|building\s*name|gate|lift|tola|floor|level|flat|apt|apartment|house|holding|h\s*#|h\s*no|bari|basa)\b/i;
    const ROAD = /\b(road|rd|lane|goli|sorok|avenue|ave|street|st)\b/i;
    // "Banasree" and "Banasree 1219" → same key (letters only, English or Bangla)
    const placeKey = s => s.toLowerCase().replace(/\d{4}/g, '').replace(/[^a-z\u0980-\u09ff]/g, '');
    const seen = new Set();
    const parts = [];

    for (let part of text.split(',')) {
      part = part.replace(/\s+/g, ' ').trim()
        .replace(/^(vill(age)?|post|p\.?o|thana|upazila|upozila|dist(rict)?|zila|area|city)\s*[:.\-]\s*/i, '') // "Vill: X" → "X"
        .replace(/^near\s+/i, '')                                    // "near Shah Ali Market" → landmark
        .replace(/^[-–.:\s]+|[-–.:\s]+$/g, '');
      if (!part || /^bangladesh$/i.test(part)) continue;
      if (INSTRUCTION.test(part)) continue;
      if (mode === 'area') {
        if (ROAD.test(part) || /^[\d\s/#-]+[a-z]?$/i.test(part)) continue; // roads, bare numbers ("Mirpur 10" stays)
        part = part.replace(/\s*\b\d{4}\b/g, '').trim(); // drop postcode
        if (!part) continue;
      }
      const key = placeKey(part);
      if (!key) continue;
      if (seen.has(key)) {
        // Same place twice: keep the one with the postcode ("Bogura 5800" over "Bogura")
        const i = parts.findIndex(x => placeKey(x) === key);
        if (i >= 0 && /\b\d{4}\b/.test(part) && !/\b\d{4}\b/.test(parts[i])) parts[i] = part;
        continue;
      }
      seen.add(key);
      parts.push(part);
    }
    return parts.concat('Bangladesh').join(', ');
  },

  // Any BD mobile format → 01XXXXXXXXX. Returns '' if it doesn't look valid.
  cleanPhone(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('880')) d = d.slice(2);       // 8801712… → 01712…
    else if (d.startsWith('88')) d = d.slice(2);
    if (d.length === 10 && d.startsWith('1')) d = '0' + d; // 1712… → 01712…
    return /^01[3-9]\d{8}$/.test(d) ? d : '';
  },

  /**
   * Turn the shipping address card text into { name, phone, address }.
   * Removes "Review address issue" and other non-address lines.
   */
  parseShippingAddress(cardText) {
    const lines = String(cardText || '')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !this.JUNK_LINES.test(l) && !/^shipping(\s+(and|&)\s+billing)?\s+address(es)?$/i.test(l));

    let phone = '';
    const rest = [];
    for (const line of lines) {
      const p = this.cleanPhone(line);
      if (!phone && p && line.replace(/[\s+\-()]/g, '').length <= 15) phone = p;
      else rest.push(line);
    }

    const name = rest.shift() || '';
    // The address exactly as the customer wrote it, plus the country:
    //   "Nowrotan Colony, …, New Bailey Road ,Dhaka" + "Dhaka" + "Bangladesh"
    //   → "Nowrotan Colony, …, New Bailey Road ,Dhaka, Bangladesh"
    // A line already in the address (Shopify's separate city line) is not repeated.
    // An email line (if Shopify shows one) is left out.
    const addressLines = [];
    const parts = () => addressLines.join(',').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    for (const l of rest) {
      if (/^\S+@\S+\.\S+$/.test(l)) continue;
      if (parts().includes(l.trim().toLowerCase())) continue; // e.g. "Dhaka" already there
      addressLines.push(l);
    }
    return { name, phone, address: addressLines.join(', '), addressLines };
  }
};
