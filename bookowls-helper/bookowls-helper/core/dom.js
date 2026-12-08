// Helpers for reading the new Shopify admin, which hides parts of the page
// inside "shadow roots". Normal document.querySelector can't see inside them.
window.BOH = window.BOH || {};

BOH.dom = {
  // Every element on the page, including inside shadow roots.
  all(root = document) {
    const out = [];
    const walk = r => r.querySelectorAll('*').forEach(el => {
      out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    });
    walk(root);
    // Never read our own boxes (panel, view, buttons) as if they were Shopify.
    return out.filter(el => !el.closest(this.OWN));
  },

  OWN: '[data-boh], .boh-panel, .boh-fab, .boh-badge, .boh-toast, .boh-notepad, .boh-add-missing',

  // Run fn while everything the extension added is hidden, so Shopify text is
  // read without our buttons mixed in (innerText skips hidden elements).
  withoutOwn(fn) {
    // Only things added INSIDE Shopify's sections. Floating panels/buttons sit
    // directly on <body>; hiding them would kick the cursor out of the notepad.
    // data-boh-nohide (the map box) is never hidden: hiding makes the map redraw.
    const own = [];
    const walk = r => r.querySelectorAll('*').forEach(el => {
      if (el.hasAttribute('data-boh') && !el.hasAttribute('data-boh-nohide') && el.parentElement !== document.body) own.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    });
    walk(document);
    const saved = own.map(el => el.style.display);
    own.forEach(el => (el.style.display = 'none'));
    try { return fn(); }
    finally { own.forEach((el, i) => (el.style.display = saved[i])); }
  },

  // Parent element, jumping out of a shadow root when needed.
  up(el) {
    if (!el) return null;
    if (el.parentElement) return el.parentElement;
    const root = el.getRootNode && el.getRootNode();
    return root && root.host ? root.host : null;
  },

  // Text written directly inside this element (not its children).
  ownText(el) {
    return [...el.childNodes]
      .filter(n => n.nodeType === 3)
      .map(n => n.textContent.trim())
      .join(' ')
      .trim();
  },

  // Elements whose own text matches. Optional tag filter, e.g. 's-heading'.
  findByText(regex, tagName) {
    return this.all().filter(el =>
      (!tagName || el.tagName.toLowerCase() === tagName) && regex.test(this.ownText(el))
    );
  },

  // Walk up until test(el) is true. Returns that element or null.
  closest(el, test, maxLevels = 10) {
    for (let i = 0; i < maxLevels && el; i++) {
      el = this.up(el);
      if (el && test(el)) return el;
    }
    return null;
  },

  // Text including shadow-root content (fallback when innerText is empty).
  deepText(el) {
    const parts = [];
    const walk = node => {
      if (node.nodeType === 3) { const t = node.textContent.trim(); if (t) parts.push(t); return; }
      if (node.nodeType !== 1 && node.nodeType !== 11) return;
      const tag = node.tagName ? node.tagName.toLowerCase() : '';
      if (tag === 'style' || tag === 'script' || tag === 'textarea') return;
      if (node.shadowRoot) walk(node.shadowRoot);
      node.childNodes.forEach(walk);
    };
    walk(el);
    return parts.join('\n');
  }
};
